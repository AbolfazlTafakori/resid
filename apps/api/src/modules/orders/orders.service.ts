import crypto from 'node:crypto';
import { HttpStatus, Injectable } from '@nestjs/common';
import {
  addRial,
  bigIntRialToSafeNumber,
  computeCodeMax,
  type CreateOrderInput,
  type CreateOrderResponse,
  ERROR_CODES,
  ORDER_COOLDOWN_MINUTES,
  ORDER_TTL_MINUTES,
  type Rial,
  toRial,
} from '@resid/shared';
import { sha256Hex } from '@resid/shared/server';
import { AppProblemException } from '../../common/errors/problem.exception';
import { patchRequestContext } from '../../common/logger/request-context';
import { RedisService } from '../../common/redis/redis.service';
import { TenancyService } from '../../common/tenancy/tenancy.service';
import type { AdminAuthContext, MerchantAuthContext } from '../../common/types/auth.types';
import { OrderEffectsService } from '../../worker/order-effects.service';
import { AuditService } from '../audit/audit.service';
import type { OrdersQueryInput } from './orders.dto';
import { OrdersRepository } from './orders.repository';
import { buildOrderDetailTimeline } from './orders-summary.helper';

function isUniqueConstraintError(err: unknown, constraintName: string): boolean {
  if (typeof err !== 'object' || err === null) return false;
  const record = err as Record<string, unknown>;
  const directMatch = record.code === '23505' && record.constraint === constraintName;
  if (directMatch) return true;
  if (typeof record.cause === 'object' && record.cause !== null) {
    const cause = record.cause as Record<string, unknown>;
    return cause.code === '23505' && cause.constraint === constraintName;
  }
  return false;
}

function serializeOrder(
  order: {
    id: string;
    merchantId: string;
    cardId: string;
    merchantOrderRef: string;
    baseAmountRial: bigint;
    code: number;
    totalAmountRial: bigint;
    status: 'pending' | 'paid' | 'expired' | 'cooling' | 'cancelled';
    reservedAt: Date;
    expiresAt: Date;
    cooldownUntil: Date;
    paidAt: Date | null;
    matchedInboundId: string | null;
    metadata: Record<string, unknown>;
    createdAt: Date;
    updatedAt: Date;
  },
  cardInfo?: { cardMasked: string; bankCode: string },
) {
  return {
    id: order.id,
    merchant_id: order.merchantId,
    card_id: order.cardId,
    merchant_order_ref: order.merchantOrderRef,
    base_amount_rial: bigIntRialToSafeNumber(order.baseAmountRial),
    code: order.code,
    total_amount_rial: bigIntRialToSafeNumber(order.totalAmountRial),
    status: order.status,
    reserved_at: order.reservedAt.toISOString(),
    expires_at: order.expiresAt.toISOString(),
    cooldown_until: order.cooldownUntil.toISOString(),
    paid_at: order.paidAt?.toISOString() ?? null,
    matched_inbound_id: order.matchedInboundId,
    metadata: order.metadata,
    created_at: order.createdAt.toISOString(),
    updated_at: order.updatedAt.toISOString(),
    ...(cardInfo
      ? {
          card_number_masked: cardInfo.cardMasked,
          bank_code: cardInfo.bankCode,
        }
      : {}),
  };
}

@Injectable()
export class OrdersService {
  constructor(
    private readonly repo: OrdersRepository,
    private readonly redis: RedisService,
    private readonly effects: OrderEffectsService,
    private readonly tenancy: TenancyService,
    private readonly audit: AuditService,
  ) {}

  private async lookupIdempotentReserve(
    merchantId: string,
    idempotencyKey: string | undefined,
    reqHash: string,
  ): Promise<CreateOrderResponse | null> {
    if (!idempotencyKey) return null;
    const cached = await this.redis.getIdempotency(merchantId, idempotencyKey);
    if (!cached) return null;
    const parsed = JSON.parse(cached) as { reqHash: string; response: CreateOrderResponse };
    if (parsed.reqHash !== reqHash) {
      throw new AppProblemException({
        status: HttpStatus.CONFLICT,
        code: ERROR_CODES.CONFLICT,
        title: 'Idempotency Key Conflict',
        detail: 'Idempotency key already used with different request payload',
      });
    }
    return parsed.response;
  }

  private async resolveCardAndAssertUniqueRef(merchantId: string, input: CreateOrderInput) {
    const card = await this.repo.findActiveCard(merchantId, input.card_id);
    if (!card) {
      throw new AppProblemException({
        status: HttpStatus.NOT_FOUND,
        code: ERROR_CODES.NOT_FOUND,
        title: 'No Active Card',
        detail: 'No active bank card found for merchant',
      });
    }
    const existingRef = await this.repo.findByMerchantRef(merchantId, input.merchant_order_ref);
    if (existingRef) {
      throw new AppProblemException({
        status: HttpStatus.CONFLICT,
        code: ERROR_CODES.DUPLICATE_ORDER_REF,
        title: 'Duplicate Order Reference',
        detail: `Order reference "${input.merchant_order_ref}" already exists`,
      });
    }
    return card;
  }

  private async allocateUniqueOrderRow(params: {
    merchantId: string;
    cardId: string;
    input: CreateOrderInput;
    baseBig: Rial;
    ttlMs: number;
    cooldownMs: number;
    randomIntFn: (min: number, maxExclusive: number) => number;
  }) {
    const codeMax = computeCodeMax(params.baseBig);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + params.ttlMs);
    const cooldownUntil = new Date(now.getTime() + params.cooldownMs);

    for (let attempt = 0; attempt < 5; attempt++) {
      const code = params.randomIntFn(1, codeMax + 1);
      const totalAmountRial: Rial = addRial(params.baseBig, toRial(code));
      try {
        const inserted = await this.repo.tryInsertReservation({
          merchantId: params.merchantId,
          cardId: params.cardId,
          merchantOrderRef: params.input.merchant_order_ref,
          baseAmountRial: params.baseBig,
          code,
          totalAmountRial,
          reservedAt: now,
          expiresAt,
          cooldownUntil,
          metadata: params.input.metadata ?? {},
        });
        if (inserted) return inserted;
      } catch (err: unknown) {
        if (isUniqueConstraintError(err, 'orders_merchant_id_merchant_order_ref_key')) {
          throw new AppProblemException({
            status: HttpStatus.CONFLICT,
            code: ERROR_CODES.DUPLICATE_ORDER_REF,
            title: 'Duplicate Order Reference',
            detail: `Order reference "${params.input.merchant_order_ref}" already exists`,
          });
        }
        throw err;
      }
    }

    throw new AppProblemException({
      status: HttpStatus.CONFLICT,
      code: ERROR_CODES.AMOUNT_RANGE_EXHAUSTED,
      title: 'Amount Range Exhausted',
      detail: 'Unable to reserve a unique payment amount after 5 attempts',
    });
  }

  async reserveOrder(
    merchant: MerchantAuthContext,
    input: CreateOrderInput,
    idempotencyKey?: string,
    randomIntFn: (min: number, maxExclusive: number) => number = (min, maxExclusive) =>
      crypto.randomInt(min, maxExclusive),
    ttlSecondsOverride?: number,
  ): Promise<CreateOrderResponse> {
    const reqHash = sha256Hex(JSON.stringify({ input, ttlSecondsOverride }));
    const cached = await this.lookupIdempotentReserve(merchant.merchantId, idempotencyKey, reqHash);
    if (cached) return cached;

    const card = await this.resolveCardAndAssertUniqueRef(merchant.merchantId, input);
    const ttlMinutes = merchant.settings.orderTtlMinutes ?? ORDER_TTL_MINUTES;
    const ttlMs = ttlSecondsOverride ? ttlSecondsOverride * 1000 : ttlMinutes * 60_000;
    const cooldownMinutes = merchant.settings.cooldownMinutes ?? ORDER_COOLDOWN_MINUTES;
    const cooldownMs = Math.max(ttlMs, cooldownMinutes * 60_000);
    const reservedRow = await this.allocateUniqueOrderRow({
      merchantId: merchant.merchantId,
      cardId: card.id,
      input,
      baseBig: toRial(input.base_amount_rial),
      ttlMs,
      cooldownMs,
      randomIntFn,
    });

    patchRequestContext({ orderId: reservedRow.id });
    this.effects.recordOrderReserved(merchant.merchantId);
    await this.effects.enqueueOrderExpiry(reservedRow.id, ttlMs);

    const response: CreateOrderResponse = {
      order_id: reservedRow.id,
      total_amount_rial: bigIntRialToSafeNumber(reservedRow.totalAmountRial),
      code: reservedRow.code,
      expires_at: reservedRow.expiresAt.toISOString(),
      card_number_masked: card.cardNumberMasked,
    };

    if (idempotencyKey) {
      await this.redis
        .setIdempotency(merchant.merchantId, idempotencyKey, JSON.stringify({ reqHash, response }))
        .catch(() => undefined);
    }
    return response;
  }

  async getOrderDetail(allowedMerchantIds: string[], orderId: string) {
    const row = await this.repo.findByIdScoped(orderId, allowedMerchantIds);
    if (!row) {
      throw new AppProblemException({
        status: HttpStatus.NOT_FOUND,
        code: ERROR_CODES.ORDER_NOT_FOUND,
        title: 'Order Not Found',
        detail: 'Order does not exist',
      });
    }

    patchRequestContext({ orderId: row.order.id, merchantId: row.order.merchantId });
    const { inbounds, deliveries } = await this.repo.findTimelineArtifacts(
      row.order.id,
      row.order.merchantId,
    );

    return {
      order: {
        ...serializeOrder(row.order, { cardMasked: row.cardMasked, bankCode: row.bankCode }),
        sheba: row.sheba,
        owner_name: row.ownerName,
      },
      timeline: buildOrderDetailTimeline({ order: row.order, inbounds, deliveries }),
      inbound_messages: inbounds.map((m) => ({
        id: m.id,
        source: m.source,
        sender: m.sender,
        package_name: m.packageName,
        body: m.body,
        bank_ts: m.bankTs.toISOString(),
        received_at: m.receivedAt.toISOString(),
        parsed: m.parsed,
        match_status: m.matchStatus,
      })),
      webhook_deliveries: deliveries.map((d) => ({
        id: d.id,
        event: d.event,
        status: d.status,
        attempts: d.attempts,
        response_code: d.responseCode,
        last_error: d.lastError,
        sent_at: d.sentAt?.toISOString() ?? null,
        created_at: d.createdAt.toISOString(),
      })),
    };
  }

  async cancelOrder(merchant: MerchantAuthContext, orderId: string) {
    const existing = await this.repo.findByIdScoped(orderId, [merchant.merchantId]);
    if (!existing) {
      throw new AppProblemException({
        status: HttpStatus.NOT_FOUND,
        code: ERROR_CODES.ORDER_NOT_FOUND,
        title: 'Order Not Found',
        detail: 'Order does not exist for this merchant',
      });
    }

    const cancelled = await this.repo.cancelIfPending(orderId, merchant.merchantId);
    if (!cancelled) {
      throw new AppProblemException({
        status: HttpStatus.CONFLICT,
        code: ERROR_CODES.ORDER_NOT_PENDING,
        title: 'Order Not Pending',
        detail: `Cannot cancel order in status "${existing.order.status}"`,
      });
    }

    patchRequestContext({ orderId });
    return serializeOrder(cancelled, {
      cardMasked: existing.cardMasked,
      bankCode: existing.bankCode,
    });
  }

  async listAdminOrders(admin: AdminAuthContext, query: OrdersQueryInput) {
    const allowedMerchantIds = admin.memberships.map((m) => m.merchantId);
    const scopedMerchantId = await this.tenancy.resolveMerchantScope(
      query.merchant_id,
      allowedMerchantIds,
    );

    const result = await this.repo.findPaginated({
      allowedMerchantIds,
      merchantId: scopedMerchantId,
      status: query.status,
      cardId: query.card_id,
      amountRial: query.amount_rial,
      minAmountRial: query.min_amount_rial,
      maxAmountRial: query.max_amount_rial,
      search: query.search,
      from: query.from ? new Date(query.from) : undefined,
      to: query.to ? new Date(query.to) : undefined,
      page: query.page,
      limit: query.limit,
      exportAll: query.export === 'csv',
    });

    return {
      items: result.items.map((r) =>
        serializeOrder(r.order, {
          cardMasked: r.cardMasked,
          bankCode: r.bankCode,
        }),
      ),
      total: result.total,
      page: query.page,
      limit: query.limit,
    };
  }

  async getAdminOrderDetail(admin: AdminAuthContext, orderId: string) {
    const allowedMerchantIds = this.tenancy.isSingleTenant
      ? [await this.tenancy.getSingleTenantMerchantId()]
      : admin.memberships.map((m) => m.merchantId);
    return this.getOrderDetail(allowedMerchantIds, orderId);
  }

  async cancelAdminOrder(admin: AdminAuthContext, orderId: string, ip: string) {
    const allowedMerchantIds = this.tenancy.isSingleTenant
      ? [await this.tenancy.getSingleTenantMerchantId()]
      : admin.memberships.map((m) => m.merchantId);
    const existing = await this.repo.findByIdScoped(orderId, allowedMerchantIds);
    if (!existing) {
      throw new AppProblemException({
        status: HttpStatus.NOT_FOUND,
        code: ERROR_CODES.ORDER_NOT_FOUND,
        title: 'Order Not Found',
        detail: 'Order does not exist',
      });
    }
    const cancelled = await this.repo.cancelIfPending(orderId, existing.order.merchantId);
    if (!cancelled) {
      throw new AppProblemException({
        status: HttpStatus.CONFLICT,
        code: ERROR_CODES.ORDER_NOT_PENDING,
        title: 'Order Not Pending',
        detail: `Cannot cancel order in status "${existing.order.status}"`,
      });
    }
    await this.audit.log({
      actorUserId: admin.userId,
      merchantId: existing.order.merchantId,
      action: 'order.cancel',
      entity: 'order',
      entityId: orderId,
      before: { status: existing.order.status },
      after: { status: 'cancelled' },
      ip,
    });
    return serializeOrder(cancelled, {
      cardMasked: existing.cardMasked,
      bankCode: existing.bankCode,
    });
  }

  async getDashboardSummary(admin: AdminAuthContext, merchantId?: string) {
    const allowedMerchantIds = admin.memberships.map((m) => m.merchantId);
    const scoped = await this.tenancy.resolveMerchantScope(merchantId, allowedMerchantIds);
    const summary = await this.repo.getSummary(allowedMerchantIds, scoped);
    return {
      today_paid_total_rial: summary.todayPaidTotalRial,
      today_paid_count: summary.todayPaidCount,
      paid_total_rial: summary.paidTotalRial,
      paid_count: summary.paidCount,
      match_rate_pct: summary.matchRatePct,
      pending_count: summary.pendingCount,
      unmatched_count: summary.unmatchedCount,
      failed_webhooks_count: summary.failedWebhooksCount,
      online_devices_count: summary.onlineDevicesCount,
      total_devices_count: summary.totalDevicesCount,
      payment_links_created: summary.paymentLinksCreated,
      payment_links_viewed: summary.paymentLinksViewed,
      payment_links_paid: summary.paymentLinksPaid,
      revenue_series_30d: summary.revenueSeries30d,
      unmatched_series_14d: summary.unmatchedSeries14d,
      recent_activity: summary.recentActivity,
    };
  }
}
