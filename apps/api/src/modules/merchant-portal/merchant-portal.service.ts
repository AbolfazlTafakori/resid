import crypto from 'node:crypto';
import { HttpStatus, Injectable } from '@nestjs/common';
import { BANK_CATALOG, merchants, plans } from '@resid/db';
import {
  bigIntRialToSafeNumber,
  ERROR_CODES,
  type MerchantSettings,
  type UpdateMerchantSettingsSelfInput,
} from '@resid/shared';
import { sealSecret } from '@resid/shared/server';
import { and, eq, isNull } from 'drizzle-orm';
import { AppConfigService } from '../../common/config/app-config.service';
import { DrizzleService } from '../../common/db/drizzle.service';
import { AppProblemException } from '../../common/errors/problem.exception';
import type { AdminAuthContext } from '../../common/types/auth.types';
import { AuditService } from '../audit/audit.service';
import { PlansService, serializePlan } from '../plans/plans.service';

export function buildMerchantScopedAdminContext(
  admin: AdminAuthContext,
  merchantId: string,
): AdminAuthContext {
  return {
    ...admin,
    role: 'owner',
    memberships: [{ merchantId, role: 'owner', merchantStatus: 'active' }],
  };
}

function mergeSelfSettingsPatch(
  before: MerchantSettings,
  input: UpdateMerchantSettingsSelfInput,
): MerchantSettings {
  return {
    ...before,
    ...(input.callback_url !== undefined ? { callbackUrl: input.callback_url } : {}),
    ...(input.callback_button_text !== undefined
      ? { callbackButtonText: input.callback_button_text }
      : {}),
    ...(input.success_text !== undefined ? { successText: input.success_text } : {}),
    ...(input.support_url !== undefined ? { supportUrl: input.support_url } : {}),
    ...(input.support_telegram !== undefined ? { supportTelegram: input.support_telegram } : {}),
    ...(input.support_phone !== undefined ? { supportPhone: input.support_phone } : {}),
    ...(input.max_auto_confirm_rial !== undefined
      ? { maxAutoConfirmRial: input.max_auto_confirm_rial }
      : {}),
    ...(input.order_ttl_minutes !== undefined ? { orderTtlMinutes: input.order_ttl_minutes } : {}),
    ...(input.cooldown_minutes !== undefined ? { cooldownMinutes: input.cooldown_minutes } : {}),
    ...(input.expose_card_holder !== undefined
      ? { exposeCardHolder: input.expose_card_holder }
      : {}),
    ...(input.expose_card_number !== undefined
      ? { exposeCardNumber: input.expose_card_number }
      : {}),
  };
}

function computeEffectiveLimit(planLimitRial: bigint | null, settingLimitRial: number | null): number | null {
  const planNum = planLimitRial !== null ? bigIntRialToSafeNumber(planLimitRial) : null;
  if (planNum !== null && settingLimitRial !== null) {
    return Math.min(planNum, settingLimitRial);
  }
  return planNum ?? settingLimitRial;
}

@Injectable()
export class MerchantPortalService {
  constructor(
    private readonly drizzle: DrizzleService,
    private readonly config: AppConfigService,
    private readonly audit: AuditService,
    private readonly plansService: PlansService,
  ) {}

  getSafeBankCatalog() {
    return {
      items: BANK_CATALOG.map((entry) => ({
        bank_code: entry.bankCode,
        bank_name_fa: entry.bankNameFa,
      })),
    };
  }

  async getSettings(merchantId: string) {
    const rows = await this.drizzle.db
      .select({ merchant: merchants, plan: plans })
      .from(merchants)
      .leftJoin(plans, eq(merchants.planId, plans.id))
      .where(and(eq(merchants.id, merchantId), isNull(merchants.deletedAt)))
      .limit(1);
    const row = rows[0];
    if (!row) {
      throw new AppProblemException({
        status: HttpStatus.NOT_FOUND,
        code: ERROR_CODES.NOT_FOUND,
        title: 'Merchant Not Found',
        detail: 'Merchant record not found',
      });
    }
    const settlement = await this.plansService.getSettlementReport({
      page: 1,
      limit: 25,
      merchant_id: merchantId,
    });
    return {
      merchant_id: row.merchant.id,
      name: row.merchant.name,
      slug: row.merchant.slug,
      status: row.merchant.status,
      has_webhook_secret: Boolean(row.merchant.webhookSecret),
      settings: row.merchant.settings,
      effective_auto_confirm_limit_rial: computeEffectiveLimit(
        row.plan?.autoConfirmLimitRial ?? null,
        row.merchant.settings.maxAutoConfirmRial ?? null,
      ),
      plan: row.plan ? serializePlan(row.plan) : null,
      settlement: settlement.items[0] ?? null,
    };
  }

  async updateSettings(
    merchantId: string,
    actorUserId: string,
    input: UpdateMerchantSettingsSelfInput,
    ip: string,
  ) {
    const existingRows = await this.drizzle.db
      .select()
      .from(merchants)
      .where(and(eq(merchants.id, merchantId), isNull(merchants.deletedAt)))
      .limit(1);
    const before = existingRows[0];
    if (!before) {
      throw new AppProblemException({
        status: HttpStatus.NOT_FOUND,
        code: ERROR_CODES.NOT_FOUND,
        title: 'Merchant Not Found',
        detail: 'Merchant record not found',
      });
    }

    const nextSettings = mergeSelfSettingsPatch(before.settings, input);
    const newSecret = input.rotate_webhook_secret
      ? `rwh_${crypto.randomBytes(24).toString('hex')}`
      : undefined;
    const sealedSecret = newSecret
      ? sealSecret(newSecret, this.config.env.APP_ENCRYPTION_KEY)
      : undefined;

    await this.drizzle.db
      .update(merchants)
      .set({
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(sealedSecret !== undefined ? { webhookSecret: sealedSecret } : {}),
        settings: nextSettings,
        updatedAt: new Date(),
      })
      .where(eq(merchants.id, merchantId));

    await this.audit.log({
      actorUserId,
      merchantId,
      action: 'merchant_portal.settings_update',
      entity: 'merchant',
      entityId: merchantId,
      before: { name: before.name, settings: before.settings },
      after: {
        name: input.name ?? before.name,
        settings: nextSettings,
        rotated_secret: Boolean(newSecret),
      },
      ip,
    });

    const latest = await this.getSettings(merchantId);
    return {
      ...latest,
      ...(newSecret ? { webhook_secret: newSecret } : {}),
    };
  }
}
