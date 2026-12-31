import crypto from 'node:crypto';
import { HttpStatus, Injectable } from '@nestjs/common';
import {
  addRial,
  bigIntRialToSafeNumber,
  computeCodeMax,
  computeOrderFeeRial,
  type CreateOrderInput,
  type CreateOrderResponse,
  DUPLICATE_DEPOSIT_WINDOW_MINUTES,
  ERROR_CODES,
  ORDER_COOLDOWN_MINUTES,
  ORDER_TTL_MINUTES,
  type OrderStatus,
  pickUniqueAmountCodeRial,
  type Rial,
  toRial,
} from '@resid/shared';
import { sha256Hex } from '@resid/shared/server';
import { alerts, merchants, orders, paymentLinks, webhookDeliveries } from '@resid/db';
import { and, eq } from 'drizzle-orm';
import { AppProblemException } from '../../common/errors/problem.exception';
import { recordOutboxEventInTx } from '../../common/events/outbox-event.util';
import { patchRequestContext } from '../../common/logger/request-context';
import { buildOrderPaidWebhookPayload } from '../../common/orders/order-paid-webhook.util';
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

/** Every suffix that keeps the total a whole Toman. */
function tomanAlignedCodes(baseAmountRial: bigint): number[] {
  const codeMax = computeCodeMax(baseAmountRial);
  const firstCode = Number((10n - (baseAmountRial % 10n)) % 10n) || 10;
  const codes: number[] = [];
  for (let code = firstCode; code <= codeMax; code += 10) codes.push(code);
  return codes;
}

interface ReservationRequest {
  merchantId: string;
  cardId: string;
  input: CreateOrderInput;
  baseBig: Rial;
  feePercent: string;
  ttlMs: number;
  cooldownMs: number;
  reuseWindowMs: number;
  randomIntFn: (min: number, maxExclusive: number) => number;
}

type ReservationCard = Awaited<ReturnType<OrdersRepository['findPayableCards']>>[number];

function serializeOrder(
  order: {
    id: string;
    merchantId: string;
    cardId: string | null;
    cryptoDepositId?: string | null;
    merchantOrderRef: string;
    baseAmountRial: bigint;
    code: number;
    totalAmountRial: bigint;
    feeRial?: bigint;
    netRial?: bigint;
    status: OrderStatus;
    reservedAt: Date;
    expiresAt: Date;
    cooldownUntil: Date;
    paidAt: Date | null;
    escalatedAt?: Date | null;
    matchedInboundId: string | null;
    metadata: Record<string, unknown>;
    createdAt: Date;
    updatedAt: Date;
  },
  cardInfo?: { cardMasked: string | null; bankCode: string | null },
) {
  return {
    id: order.id,
    merchant_id: order.merchantId,
    card_id: order.cardId,
    ...(order.cryptoDepositId
      ? { payment_method: 'crypto', crypto_deposit_id: order.cryptoDepositId }
      : {}),
    merchant_order_ref: order.merchantOrderRef,
    base_amount_rial: bigIntRialToSafeNumber(order.baseAmountRial),
    code: order.code,
    total_amount_rial: bigIntRialToSafeNumber(order.totalAmountRial),
    fee_rial: bigIntRialToSafeNumber(order.feeRial ?? 0n),
    net_rial: bigIntRialToSafeNumber(order.netRial ?? order.totalAmountRial),
    status: order.status,
    reserved_at: order.reservedAt.toISOString(),
    expires_at: order.expiresAt.toISOString(),
    cooldown_until: order.cooldownUntil.toISOString(),
    paid_at: order.paidAt?.toISOString() ?? null,
    escalated_at: order.escalatedAt?.toISOString() ?? null,
    matched_inbound_id: order.matchedInboundId,
    metadata: order.metadata,
    created_at: order.createdAt.toISOString(),
    updated_at: order.updatedAt.toISOString(),
    ...(cardInfo && order.cardId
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

  /** Exposes the card-availability check to other modules without leaking repository internals. */
  async findActiveCard(merchantId: string, cardId: string) {
    return this.repo.findActiveCard(merchantId, cardId);
  }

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

  /** The merchant's cards, starting with the one whose turn it is and followed by the others. */
  private async rotateCards(merchantId: string): Promise<ReservationCard[]> {
    const payable = await this.repo.findPayableCards(merchantId);
    if (payable.length < 2) return payable;
    // Shops that share the same cards also share their turns.
    const cardSet = sha256Hex(payable.map((card) => card.id).join());
    const turn = await this.redis
      .nextCardTurn(cardSet)
      .catch(() => crypto.randomInt(payable.length));
    const start = turn % payable.length;
    return [...payable.slice(start), ...payable.slice(0, start)];
  }

  private async resolveCardsAndAssertUniqueRef(
    merchantId: string,
    input: CreateOrderInput,
  ): Promise<ReservationCard[]> {
    // A card the caller pinned is the only candidate.
    const pinned = input.card_id ? await this.repo.findActiveCard(merchantId, input.card_id) : null;
    const candidates = input.card_id
      ? [pinned].filter((card) => card !== null)
      : await this.rotateCards(merchantId);
    if (candidates.length === 0) {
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
    return candidates;
  }

  private async tryReserveCode(request: ReservationRequest, code: number, now: Date) {
    const totalAmountRial: Rial = addRial(request.baseBig, toRial(code));
    const { feeRial, netRial } = computeOrderFeeRial(totalAmountRial, request.feePercent);
    try {
      return await this.repo.tryInsertReservation({
        merchantId: request.merchantId,
        cardId: request.cardId,
        merchantOrderRef: request.input.merchant_order_ref,
        baseAmountRial: request.baseBig,
        code,
        totalAmountRial,
        feeRial,
        netRial,
        reservedAt: now,
        expiresAt: new Date(now.getTime() + request.ttlMs),
        cooldownUntil: new Date(now.getTime() + request.cooldownMs),
        metadata: request.input.metadata ?? {},
        reuseWindowMs: request.reuseWindowMs,
      });
    } catch (err: unknown) {
      if (isUniqueConstraintError(err, 'orders_merchant_id_merchant_order_ref_key')) {
        throw new AppProblemException({
          status: HttpStatus.CONFLICT,
          code: ERROR_CODES.DUPLICATE_ORDER_REF,
          title: 'Duplicate Order Reference',
          detail: `Order reference "${request.input.merchant_order_ref}" already exists`,
        });
      }
      throw err;
    }
  }

  /** Walks the codes still free, from a random start so concurrent callers rarely collide. */
  private async reserveFromFreeCodes(request: ReservationRequest, now: Date) {
    const codes = tomanAlignedCodes(request.baseBig);
    const held = await this.repo.findHeldTotals({
      cardId: request.cardId,
      minTotalRial: request.baseBig,
      maxTotalRial: request.baseBig + BigInt(computeCodeMax(request.baseBig)),
      reuseWindowMs: request.reuseWindowMs,
    });
    const free = codes.filter((code) => !held.has(request.baseBig + BigInt(code)));
    const start = free.length > 0 ? request.randomIntFn(0, free.length) : 0;
    for (const code of [...free.slice(start), ...free.slice(0, start)]) {
      const inserted = await this.tryReserveCode(request, code, now);
      if (inserted) return inserted;
    }
    return null;
  }

  private async reserveOnCard(request: ReservationRequest, now: Date) {
    // Random picks are cheapest; a crowded range falls back to reading which codes are left.
    const maxRandomAttempts = 10;
    for (let attempt = 0; attempt < maxRandomAttempts; attempt++) {
      const code = pickUniqueAmountCodeRial(request.baseBig, request.randomIntFn);
      const inserted = await this.tryReserveCode(request, code, now);
      if (inserted) return inserted;
    }
    return this.reserveFromFreeCodes(request, now);
  }

  /**
   * Tries every candidate card. Only when all of them are full are amounts of closed orders given
   * out early, and never before a repeated deposit for them could still arrive.
   */
  private async allocateUniqueOrderRow(
    request: Omit<ReservationRequest, 'cardId'>,
    candidates: ReservationCard[],
  ) {
    const now = new Date();
    for (const card of candidates) {
      const row = await this.reserveOnCard({ ...request, cardId: card.id }, now);
      if (row) return { row, card };
    }

    const shortestReuseMs = DUPLICATE_DEPOSIT_WINDOW_MINUTES * 60_000;
    if (request.reuseWindowMs > shortestReuseMs) {
      for (const card of candidates) {
        const row = await this.reserveFromFreeCodes(
          { ...request, cardId: card.id, reuseWindowMs: shortestReuseMs },
          now,
        );
        if (row) return { row, card };
      }
    }

    throw new AppProblemException({
      status: HttpStatus.CONFLICT,
      code: ERROR_CODES.AMOUNT_RANGE_EXHAUSTED,
      title: 'Amount Range Exhausted',
      detail: 'No unique payment amount is free for this base amount on any card',
    });
  }

  private async assertPlanOrderBounds(merchantId: string, baseBig: bigint): Promise<string> {
    const planInfo = await this.repo.findMerchantPlanFeeAndBounds(merchantId);
    if (
      !planInfo?.planActive ||
      planInfo.minAmountRial === null ||
      planInfo.maxAmountRial === null
    ) {
      return planInfo?.feePercent ?? '0.00';
    }
    if (baseBig < planInfo.minAmountRial || baseBig > planInfo.maxAmountRial) {
      throw new AppProblemException({
        status: HttpStatus.BAD_REQUEST,
        code: ERROR_CODES.VALIDATION_ERROR,
        title: 'Amount Outside Plan Limits',
        detail: `Order base amount must be between ${planInfo.minAmountRial} and ${planInfo.maxAmountRial} Rial for your current plan`,
      });
    }
    return planInfo.feePercent ?? '0.00';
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

    const baseBig = toRial(input.base_amount_rial);
    const feePercent = await this.assertPlanOrderBounds(merchant.merchantId, baseBig);
    const candidates = await this.resolveCardsAndAssertUniqueRef(merchant.merchantId, input);
    const ttlMinutes = merchant.settings.orderTtlMinutes ?? ORDER_TTL_MINUTES;
    const ttlMs = ttlSecondsOverride ? ttlSecondsOverride * 1000 : ttlMinutes * 60_000;
    const cooldownMinutes = merchant.settings.cooldownMinutes ?? ORDER_COOLDOWN_MINUTES;
    const cooldownMs = Math.max(ttlMs, cooldownMinutes * 60_000);
    const { row: reservedRow, card } = await this.allocateUniqueOrderRow(
      {
        merchantId: merchant.merchantId,
        input,
        baseBig,
        feePercent,
        ttlMs,
        cooldownMs,
        reuseWindowMs: Math.max(cooldownMinutes, DUPLICATE_DEPOSIT_WINDOW_MINUTES) * 60_000,
        randomIntFn,
      },
      candidates,
    );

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

  private async executeConfirmPaidReviewTx(params: {
    tx: Parameters<Parameters<OrdersRepository['runInTransaction']>[0]>[0];
    orderId: string;
    merchantId: string;
    now: Date;
  }) {
    const lockedRows = await params.tx
      .select()
      .from(orders)
      .where(and(eq(orders.id, params.orderId), eq(orders.merchantId, params.merchantId)))
      .for('update')
      .limit(1);
    const locked = lockedRows[0];
    if (!locked || locked.status !== 'paid_review') {
      throw new AppProblemException({
        status: HttpStatus.CONFLICT,
        code: ERROR_CODES.ORDER_NOT_PENDING,
        title: 'Order Not In Review',
        detail: `Order cannot be confirmed from status "${locked?.status ?? 'unknown'}"`,
      });
    }
    const updatedOrderRows = await params.tx
      .update(orders)
      .set({ status: 'paid', escalatedAt: null, updatedAt: params.now })
      .where(eq(orders.id, params.orderId))
      .returning();
    const updatedLinks = await params.tx
      .update(paymentLinks)
      .set({ status: 'paid', updatedAt: params.now })
      .where(and(eq(paymentLinks.orderId, params.orderId), eq(paymentLinks.status, 'paid_review')))
      .returning({ publicId: paymentLinks.publicId, orderRef: paymentLinks.orderRef });

    const outbox = await this.emitReviewApprovedWebhooksInTx(params.tx, {
      order: locked,
      paymentLink: updatedLinks[0] ?? null,
      now: params.now,
    });
    return {
      updatedOrder: updatedOrderRows[0] ?? locked,
      publicId: updatedLinks[0]?.publicId ?? null,
      ...outbox,
    };
  }

  async confirmPaidReviewOrder(
    allowedMerchantIds: string[],
    orderId: string,
    actorUserId: string,
    ip: string,
  ) {
    const existing = await this.repo.findByIdScoped(orderId, allowedMerchantIds);
    if (!existing) {
      throw new AppProblemException({
        status: HttpStatus.NOT_FOUND,
        code: ERROR_CODES.ORDER_NOT_FOUND,
        title: 'Order Not Found',
        detail: 'Order does not exist',
      });
    }
    const now = new Date();
    const txOut = await this.repo.runInTransaction((tx) =>
      this.executeConfirmPaidReviewTx({
        tx,
        orderId,
        merchantId: existing.order.merchantId,
        now,
      }),
    );

    await this.effects.enqueueWebhookDelivery(txOut.legacyDeliveryId);
    await this.effects.enqueueWebhookDeliveries(txOut.outboxDeliveryIds, true);
    await this.effects.publishPaymentLinkStatus(txOut.publicId, 'paid');
    await this.audit.log({
      actorUserId,
      merchantId: existing.order.merchantId,
      action: 'order.paid_review_confirm',
      entity: 'order',
      entityId: orderId,
      before: { status: 'paid_review' },
      after: { status: 'paid' },
      ip,
    });
    return serializeOrder(txOut.updatedOrder, {
      cardMasked: existing.cardMasked,
      bankCode: existing.bankCode,
    });
  }

  private async emitReviewApprovedWebhooksInTx(
    tx: Parameters<Parameters<OrdersRepository['runInTransaction']>[0]>[0],
    params: {
      order: typeof orders.$inferSelect;
      paymentLink: { publicId: string; orderRef: string } | null;
      now: Date;
    },
  ) {
    let outboxDeliveryIds: string[] = [];
    if (params.paymentLink) {
      const outbox = await recordOutboxEventInTx(tx, {
        merchantId: params.order.merchantId,
        paymentLinkId: params.paymentLink.publicId,
        orderId: params.order.id,
        event: 'payment_link.paid',
        createdAt: params.now,
        data: {
          payment_link_id: params.paymentLink.publicId,
          order_ref: params.paymentLink.orderRef,
          total_rial: bigIntRialToSafeNumber(params.order.totalAmountRial),
          status: 'paid',
          paid_at: (params.order.paidAt ?? params.now).toISOString(),
          inbound_source: 'manual',
        },
      });
      outboxDeliveryIds = outbox.deliveryIds;
    }

    const mRows = await tx
      .select({ webhookUrl: merchants.webhookUrl })
      .from(merchants)
      .where(eq(merchants.id, params.order.merchantId))
      .limit(1);
    let legacyDeliveryId: string | null = null;
    if (mRows[0]?.webhookUrl) {
      const del = await tx
        .insert(webhookDeliveries)
        .values({
          merchantId: params.order.merchantId,
          orderId: params.order.id,
          event: 'order.paid',
          status: 'pending',
          payload: buildOrderPaidWebhookPayload({
            order: params.order,
            inboundId: params.order.matchedInboundId ?? params.order.id,
            paidAt: params.order.paidAt ?? params.now,
            manualConfirmation: true,
          }),
        })
        .returning({ id: webhookDeliveries.id });
      legacyDeliveryId = del[0]?.id ?? null;
    }
    return { outboxDeliveryIds, legacyDeliveryId };
  }

  private async commitEscalateOrderInTx(order: typeof orders.$inferSelect, now: Date) {
    return this.repo.runInTransaction(async (tx) => {
      const rows = await tx
        .update(orders)
        .set({ escalatedAt: now, updatedAt: now })
        .where(eq(orders.id, order.id))
        .returning();
      await tx.insert(alerts).values({
        merchantId: order.merchantId,
        rule: 'unmatched_waiting',
        severity: 'warning',
        entityId: order.id,
        dedupeKey: `paid_review:${order.id}`,
        title: 'سفارش نیازمند بررسی ارجاع شد',
        message: `سفارش ${order.merchantOrderRef} به مبلغ ${order.totalAmountRial.toString()} ریال توسط پذیرنده به مالک سامانه ارجاع شد.`,
        metadata: {
          order_id: order.id,
          merchant_order_ref: order.merchantOrderRef,
          total_amount_rial: Number(order.totalAmountRial),
        },
      });
      return rows[0] ?? order;
    });
  }

  async escalatePaidReviewOrder(
    allowedMerchantIds: string[],
    orderId: string,
    actorUserId: string,
    ip: string,
  ) {
    const existing = await this.repo.findByIdScoped(orderId, allowedMerchantIds);
    if (!existing) {
      throw new AppProblemException({
        status: HttpStatus.NOT_FOUND,
        code: ERROR_CODES.ORDER_NOT_FOUND,
        title: 'Order Not Found',
        detail: 'Order does not exist',
      });
    }
    if (existing.order.status !== 'paid_review') {
      throw new AppProblemException({
        status: HttpStatus.CONFLICT,
        code: ERROR_CODES.ORDER_NOT_PENDING,
        title: 'Order Not In Review',
        detail: `Only paid_review orders can be escalated (status: "${existing.order.status}")`,
      });
    }
    const now = new Date();
    const updated = await this.commitEscalateOrderInTx(existing.order, now);
    await this.audit.log({
      actorUserId,
      merchantId: existing.order.merchantId,
      action: 'order.paid_review_escalate',
      entity: 'order',
      entityId: orderId,
      before: { escalated_at: existing.order.escalatedAt?.toISOString() ?? null },
      after: { escalated_at: now.toISOString() },
      ip,
    });
    return serializeOrder(updated, {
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
