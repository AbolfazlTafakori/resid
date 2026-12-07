import { HttpStatus, Injectable } from '@nestjs/common';
import { plans } from '@resid/db';
import {
  bigIntRialToSafeNumber,
  type CreatePlanInput,
  ERROR_CODES,
  type UpdatePlanInput,
} from '@resid/shared';
import { AppProblemException } from '../../common/errors/problem.exception';
import type { AdminAuthContext } from '../../common/types/auth.types';
import { AuditService } from '../audit/audit.service';
import type { SettlementQueryInput } from './plans.dto';
import { PlansRepository } from './plans.repository';

export function serializePlan(row: typeof plans.$inferSelect, merchantsCount?: number) {
  return {
    id: row.id,
    name: row.name,
    display_name_fa: row.displayNameFa,
    fee_percent: Number(row.feePercent),
    min_amount_rial: bigIntRialToSafeNumber(row.minAmountRial),
    max_amount_rial: bigIntRialToSafeNumber(row.maxAmountRial),
    auto_confirm_limit_rial:
      row.autoConfirmLimitRial !== null ? bigIntRialToSafeNumber(row.autoConfirmLimitRial) : null,
    features: row.features,
    active: row.active,
    ...(merchantsCount !== undefined ? { merchants_count: merchantsCount } : {}),
    created_at: row.createdAt.toISOString(),
    updated_at: row.updatedAt.toISOString(),
  };
}

function buildPlanUpdatePatch(input: UpdatePlanInput) {
  return {
    ...(input.display_name_fa !== undefined ? { displayNameFa: input.display_name_fa } : {}),
    ...(input.fee_percent !== undefined ? { feePercent: input.fee_percent.toFixed(2) } : {}),
    ...(input.min_amount_rial !== undefined ? { minAmountRial: BigInt(input.min_amount_rial) } : {}),
    ...(input.max_amount_rial !== undefined ? { maxAmountRial: BigInt(input.max_amount_rial) } : {}),
    ...(input.auto_confirm_limit_rial !== undefined
      ? {
          autoConfirmLimitRial:
            input.auto_confirm_limit_rial !== null ? BigInt(input.auto_confirm_limit_rial) : null,
        }
      : {}),
    ...(input.features !== undefined ? { features: input.features } : {}),
    ...(input.active !== undefined ? { active: input.active } : {}),
  };
}

@Injectable()
export class PlansService {
  constructor(
    private readonly repo: PlansRepository,
    private readonly audit: AuditService,
  ) {}

  async listPlans() {
    const rows = await this.repo.listPlansWithMerchantCounts();
    return {
      items: rows.map((r) => serializePlan(r.plan, r.merchantsCount)),
    };
  }

  async createPlan(admin: AdminAuthContext, input: CreatePlanInput, ip: string) {
    if (input.min_amount_rial > input.max_amount_rial) {
      throw new AppProblemException({
        status: HttpStatus.BAD_REQUEST,
        code: ERROR_CODES.VALIDATION_ERROR,
        title: 'Invalid Amount Range',
        detail: 'min_amount_rial cannot exceed max_amount_rial',
      });
    }
    const existing = await this.repo.findPlanByName(input.name);
    if (existing) {
      throw new AppProblemException({
        status: HttpStatus.CONFLICT,
        code: ERROR_CODES.CONFLICT,
        title: 'Duplicate Plan Name',
        detail: `Plan "${input.name}" already exists`,
      });
    }
    const created = await this.repo.createPlan({
      name: input.name,
      displayNameFa: input.display_name_fa,
      feePercent: input.fee_percent.toFixed(2),
      minAmountRial: BigInt(input.min_amount_rial),
      maxAmountRial: BigInt(input.max_amount_rial),
      autoConfirmLimitRial:
        input.auto_confirm_limit_rial !== undefined && input.auto_confirm_limit_rial !== null
          ? BigInt(input.auto_confirm_limit_rial)
          : null,
      features: input.features,
      active: input.active,
    });
    if (!created) throw new Error('Failed to create plan');
    const serialized = serializePlan(created);
    await this.audit.log({
      actorUserId: admin.userId,
      merchantId: null,
      action: 'plan.create',
      entity: 'plan',
      entityId: created.id,
      before: null,
      after: serialized,
      ip,
    });
    return serialized;
  }

  async updatePlan(admin: AdminAuthContext, planId: string, input: UpdatePlanInput, ip: string) {
    const before = await this.repo.findPlanById(planId);
    if (!before) {
      throw new AppProblemException({
        status: HttpStatus.NOT_FOUND,
        code: ERROR_CODES.NOT_FOUND,
        title: 'Plan Not Found',
        detail: 'Requested plan does not exist',
      });
    }
    const nextMin = input.min_amount_rial !== undefined ? BigInt(input.min_amount_rial) : before.minAmountRial;
    const nextMax = input.max_amount_rial !== undefined ? BigInt(input.max_amount_rial) : before.maxAmountRial;
    if (nextMin > nextMax) {
      throw new AppProblemException({
        status: HttpStatus.BAD_REQUEST,
        code: ERROR_CODES.VALIDATION_ERROR,
        title: 'Invalid Amount Range',
        detail: 'min_amount_rial cannot exceed max_amount_rial',
      });
    }
    const updated = await this.repo.updatePlan(planId, buildPlanUpdatePatch(input));
    if (!updated) throw new Error('Failed to update plan');
    const after = serializePlan(updated);
    await this.audit.log({
      actorUserId: admin.userId,
      merchantId: null,
      action: 'plan.update',
      entity: 'plan',
      entityId: planId,
      before: serializePlan(before),
      after,
      ip,
    });
    return after;
  }

  async assignMerchantPlan(
    admin: AdminAuthContext,
    merchantId: string,
    planId: string | null,
    ip: string,
  ) {
    const merchant = await this.repo.findMerchantById(merchantId);
    if (!merchant) {
      throw new AppProblemException({
        status: HttpStatus.NOT_FOUND,
        code: ERROR_CODES.NOT_FOUND,
        title: 'Merchant Not Found',
        detail: 'Merchant does not exist',
      });
    }
    if (planId) {
      const plan = await this.repo.findPlanById(planId);
      if (!plan) {
        throw new AppProblemException({
          status: HttpStatus.NOT_FOUND,
          code: ERROR_CODES.NOT_FOUND,
          title: 'Plan Not Found',
          detail: 'Target plan does not exist',
        });
      }
    }
    const updated = await this.repo.updateMerchantPlan(merchantId, planId);
    await this.audit.log({
      actorUserId: admin.userId,
      merchantId,
      action: 'merchant.assign_plan',
      entity: 'merchant',
      entityId: merchantId,
      before: { plan_id: merchant.planId },
      after: { plan_id: updated?.planId ?? planId },
      ip,
    });
    return {
      merchant_id: merchantId,
      plan_id: updated?.planId ?? planId,
    };
  }

  async getMerchantPlanSummary(merchantId: string) {
    const row = await this.repo.getMerchantWithPlan(merchantId);
    if (!row || !row.plan) {
      return null;
    }
    return serializePlan(row.plan);
  }

  async getSettlementReport(query: SettlementQueryInput) {
    const from = query.from ? new Date(query.from) : undefined;
    const to = query.to ? new Date(query.to) : undefined;
    const raw = await this.repo.aggregateSettlement({
      ...(query.merchant_id ? { merchantId: query.merchant_id } : {}),
      ...(from ? { from } : {}),
      ...(to ? { to } : {}),
    });

    const paidMap = new Map(raw.paidAgg.map((r) => [r.merchantId, r]));
    const reviewMap = new Map(raw.reviewAgg.map((r) => [r.merchantId, r]));

    const items = raw.merchantRows.map((m) =>
      this.mapSettlementRow(m, paidMap.get(m.merchantId), reviewMap.get(m.merchantId)),
    );

    const totals = items.reduce(
      (acc, row) => ({
        paid_count: acc.paid_count + row.paid_count,
        gross_rial: acc.gross_rial + row.gross_rial,
        fee_rial: acc.fee_rial + row.fee_rial,
        net_rial: acc.net_rial + row.net_rial,
        paid_review_count: acc.paid_review_count + row.paid_review_count,
      }),
      { paid_count: 0, gross_rial: 0, fee_rial: 0, net_rial: 0, paid_review_count: 0 },
    );

    return { items, totals };
  }

  private extractNumericBigSum(value?: string): number {
    return Number(BigInt(value ?? '0'));
  }

  private mapSettlementRow(
    merchant: {
      merchantId: string;
      merchantName: string;
      merchantSlug: string;
      planName: string | null;
      planDisplayNameFa: string | null;
      feePercent: string | null;
    },
    paid?: { paidCount: number; grossRial: string; feeRial: string; netRial: string },
    review?: { reviewCount: number; reviewRial: string },
  ) {
    return {
      merchant_id: merchant.merchantId,
      merchant_name: merchant.merchantName,
      merchant_slug: merchant.merchantSlug,
      plan_name: merchant.planName ?? 'none',
      plan_display_name_fa: merchant.planDisplayNameFa ?? 'بدون پلن',
      fee_percent: merchant.feePercent ? Number(merchant.feePercent) : 0,
      paid_count: paid?.paidCount ?? 0,
      gross_rial: this.extractNumericBigSum(paid?.grossRial),
      fee_rial: this.extractNumericBigSum(paid?.feeRial),
      net_rial: this.extractNumericBigSum(paid?.netRial),
      paid_review_count: review?.reviewCount ?? 0,
      paid_review_rial: this.extractNumericBigSum(review?.reviewRial),
    };
  }
}
