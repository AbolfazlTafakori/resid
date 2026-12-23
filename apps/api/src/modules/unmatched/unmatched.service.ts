import { HttpStatus, Injectable, Optional } from '@nestjs/common';
import { paymentLinks } from '@resid/db';
import { bigIntRialToSafeNumber, ERROR_CODES, INBOUND_MATCH_LOOKBACK_MINUTES } from '@resid/shared';
import { and, eq, inArray } from 'drizzle-orm';
import { AppProblemException } from '../../common/errors/problem.exception';
import { recordOutboxEventInTx } from '../../common/events/outbox-event.util';
import { buildOrderPaidWebhookPayload } from '../../common/orders/order-paid-webhook.util';
import { RedisService } from '../../common/redis/redis.service';
import { TenancyService } from '../../common/tenancy/tenancy.service';
import type { AdminAuthContext } from '../../common/types/auth.types';
import { QueueService } from '../../worker/queue.service';
import { AuditService } from '../audit/audit.service';
import { EXPLAIN_LOOKBACK_MS, explainOrder } from '../ingest/explain-unmatched';
import { effectiveBankTime } from '../ingest/match-decision';
import type { UnmatchedQueryInput } from './unmatched.dto';
import { UnmatchedRepository, type UnmatchedTx } from './unmatched.repository';

function extractParsedAmountRial(parsed: unknown): number | null {
  if (!parsed || typeof parsed !== 'object' || !('amountRial' in parsed)) {
    return null;
  }
  const amt = (parsed as Record<string, unknown>).amountRial;
  return typeof amt === 'number' && Number.isInteger(amt) && amt > 0 ? amt : null;
}

type UnmatchedItem = Awaited<ReturnType<UnmatchedRepository['findPaginated']>>['items'][number];
type CandidateOrder = Awaited<ReturnType<UnmatchedRepository['findCandidateOrders']>>[number];

/** Open orders with the exact total on any card, plus the explanations available on the device's card. */
function isCandidateFor(item: UnmatchedItem, order: CandidateOrder, amountRial: bigint): boolean {
  if (order.cardOwnerId !== item.merchantId) return false;
  if (order.status === 'pending' && order.totalAmountRial === amountRial) return true;
  if (item.cardId && order.cardId !== item.cardId) return false;
  const reason = explainOrder(order, {
    amountRial,
    paymentTime: effectiveBankTime(item.bankTs, item.receivedAt),
    graceMinutes: INBOUND_MATCH_LOOKBACK_MINUTES,
  });
  return reason !== null && reason !== 'POSSIBLE_DOUBLE_PAYMENT';
}

function serializeCandidate(order: CandidateOrder, amountRial: number) {
  const totalRial = bigIntRialToSafeNumber(order.totalAmountRial);
  return {
    id: order.id,
    merchant_order_ref: order.merchantOrderRef,
    merchant_name: order.merchantName,
    total_amount_rial: totalRial,
    card_id: order.cardId,
    expires_at: order.expiresAt.toISOString(),
    status: order.status,
    amount_diff_rial: amountRial - totalRial,
  };
}

@Injectable()
export class UnmatchedService {
  constructor(
    private readonly repo: UnmatchedRepository,
    private readonly tenancy: TenancyService,
    private readonly queue: QueueService,
    private readonly audit: AuditService,
    @Optional() private readonly redis?: RedisService,
  ) {}

  private async loadCandidateOrders(
    items: UnmatchedItem[],
    allowedMerchantIds: string[],
  ): Promise<CandidateOrder[]> {
    const priced = items.filter((item) => extractParsedAmountRial(item.parsed) !== null);
    if (priced.length === 0) return [];
    const oldest = Math.min(
      ...priced.map((item) => effectiveBankTime(item.bankTs, item.receivedAt).getTime()),
    );
    return this.repo.findCandidateOrders({
      cardOwnerIds: [...new Set(priced.map((item) => item.merchantId))],
      allowedMerchantIds,
      amounts: [...new Set(priced.map((item) => BigInt(extractParsedAmountRial(item.parsed) ?? 0)))],
      closedSince: new Date(oldest - EXPLAIN_LOOKBACK_MS),
    });
  }

  private candidatesFor(item: UnmatchedItem, orders: CandidateOrder[]) {
    const amountRial = extractParsedAmountRial(item.parsed);
    if (amountRial === null) return [];
    return orders
      .filter((order) => isCandidateFor(item, order, BigInt(amountRial)))
      .map((order) => serializeCandidate(order, amountRial));
  }

  async list(admin: AdminAuthContext, query: UnmatchedQueryInput) {
    const allowedMerchantIds = admin.memberships.map((m) => m.merchantId);
    const scopedMerchantId = await this.tenancy.resolveMerchantScope(
      query.merchant_id,
      allowedMerchantIds,
    );

    const result = await this.repo.findPaginated({
      allowedMerchantIds,
      merchantId: scopedMerchantId,
      includeInvalid: query.include_invalid,
      page: query.page,
      limit: query.limit,
      exportAll: query.export === 'csv',
    });

    const candidateOrders = await this.loadCandidateOrders(result.items, allowedMerchantIds);

    return {
      items: result.items.map((m) => ({
        id: m.id,
        merchant_id: m.merchantId,
        device_id: m.deviceId,
        card_id: m.cardId,
        source: m.source,
        sender: m.sender,
        package_name: m.packageName,
        body: m.body,
        bank_ts: m.bankTs.toISOString(),
        received_at: m.receivedAt.toISOString(),
        parsed: m.parsed,
        match_status: m.matchStatus,
        failure_reason: m.failureReason,
        candidate_orders: this.candidatesFor(m, candidateOrders),
      })),
      total: result.total,
      page: query.page,
      limit: query.limit,
    };
  }

  private async lockAndValidateConfirmTargets(
    tx: Parameters<Parameters<UnmatchedRepository['runInTransaction']>[0]>[0],
    allowedMerchantIds: string[],
    inboundId: string,
    orderId: string,
  ) {
    const inbound = await this.repo.lockInbound(tx, inboundId);
    if (!inbound) {
      throw new AppProblemException({
        status: HttpStatus.NOT_FOUND,
        code: ERROR_CODES.NOT_FOUND,
        title: 'Inbound Message Not Found',
        detail: 'Inbound message does not exist',
      });
    }
    await this.tenancy.resolveMerchantScope(inbound.merchantId, allowedMerchantIds);
    if (inbound.matchStatus !== 'unmatched' && inbound.matchStatus !== 'invalid') {
      throw new AppProblemException({
        status: HttpStatus.CONFLICT,
        code: ERROR_CODES.CONFLICT,
        title: 'Invalid Inbound State',
        detail: `Inbound message is already in status "${inbound.matchStatus}"`,
      });
    }

    const order = await this.repo.lockOrderOnCardOf(tx, orderId, inbound.merchantId);
    if (!order) {
      throw new AppProblemException({
        status: HttpStatus.NOT_FOUND,
        code: ERROR_CODES.ORDER_NOT_FOUND,
        title: 'Order Not Found',
        detail: 'Target order does not exist for this merchant',
      });
    }
    await this.tenancy.resolveMerchantScope(order.merchantId, allowedMerchantIds);
    // The money has arrived, so an order that ran out of time can still be settled by hand.
    if (order.status !== 'pending' && order.status !== 'cooling' && order.status !== 'expired') {
      throw new AppProblemException({
        status: HttpStatus.CONFLICT,
        code: ERROR_CODES.ORDER_NOT_PENDING,
        title: 'Order Cannot Be Confirmed',
        detail: `Order must be pending, cooling or expired to confirm (current status: "${order.status}")`,
      });
    }
    return { inbound, order };
  }

  private async confirmLinkedPaymentLinkInTx(params: {
    tx: UnmatchedTx;
    order: { id: string; merchantId: string; totalAmountRial: bigint };
    paidAt: Date;
  }): Promise<{ publicId: string | null; outboxDeliveryIds: string[] }> {
    const dbTx = params.tx as unknown as { update?: typeof params.tx.update };
    if (typeof dbTx.update !== 'function') {
      return { publicId: null, outboxDeliveryIds: [] };
    }
    const updatedLinks = await params.tx
      .update(paymentLinks)
      .set({
        status: 'paid',
        paidAt: params.paidAt,
        inboundSource: 'manual',
        expiredAt: null,
        updatedAt: params.paidAt,
      })
      .where(
        and(
          eq(paymentLinks.orderId, params.order.id),
          inArray(paymentLinks.status, ['pending', 'expired']),
        ),
      )
      .returning({ publicId: paymentLinks.publicId, orderRef: paymentLinks.orderRef });

    const pl = updatedLinks[0];
    if (!pl) {
      return { publicId: null, outboxDeliveryIds: [] };
    }
    const outbox = await recordOutboxEventInTx(params.tx, {
      merchantId: params.order.merchantId,
      paymentLinkId: pl.publicId,
      orderId: params.order.id,
      event: 'payment_link.manual_confirmed',
      createdAt: params.paidAt,
      data: {
        payment_link_id: pl.publicId,
        order_ref: pl.orderRef,
        total_rial: bigIntRialToSafeNumber(params.order.totalAmountRial),
        status: 'paid',
        paid_at: params.paidAt.toISOString(),
        inbound_source: 'manual',
      },
    });
    return { publicId: pl.publicId, outboxDeliveryIds: outbox.deliveryIds };
  }

  private async executeConfirmTx(
    tx: UnmatchedTx,
    allowedMerchantIds: string[],
    inboundId: string,
    orderId: string,
  ) {
    const { inbound, order } = await this.lockAndValidateConfirmTargets(
      tx,
      allowedMerchantIds,
      inboundId,
      orderId,
    );

    const paidAt = new Date();
    const confirmed = await this.repo.markConfirmed(tx, {
      inboundId: inbound.id,
      orderId: order.id,
      merchantId: order.merchantId,
      paidAt,
    });
    if (!confirmed) {
      throw new AppProblemException({
        status: HttpStatus.CONFLICT,
        code: ERROR_CODES.ORDER_NOT_PENDING,
        title: 'Order Already Resolved',
        detail: 'Order status changed concurrently before manual confirmation committed',
      });
    }

    const linkOutcome = await this.confirmLinkedPaymentLinkInTx({ tx, order, paidAt });

    const webhookUrl = await this.repo.findMerchantWebhookUrl(tx, order.merchantId);
    const delivery = webhookUrl
      ? await this.repo.insertWebhookDelivery(tx, {
          merchantId: order.merchantId,
          orderId: order.id,
          event: 'order.paid',
          payload: buildOrderPaidWebhookPayload({
            order,
            inboundId: inbound.id,
            paidAt,
            manualConfirmation: true,
          }),
        })
      : null;

    return {
      inboundId: inbound.id,
      merchantId: order.merchantId,
      beforeInboundStatus: inbound.matchStatus,
      beforeOrderStatus: order.status,
      orderId: order.id,
      parsedAmountRial: extractParsedAmountRial(inbound.parsed),
      orderTotalRial: bigIntRialToSafeNumber(order.totalAmountRial),
      deliveryIdToEnqueue: delivery?.id ?? null,
      outboxDeliveryIds: linkOutcome.outboxDeliveryIds,
      paymentLinkPublicId: linkOutcome.publicId,
    };
  }

  async confirmToOrder(admin: AdminAuthContext, inboundId: string, orderId: string, ip: string) {
    const allowedMerchantIds = admin.memberships.map((m) => m.merchantId);
    const outcome = await this.repo.runInTransaction((tx) =>
      this.executeConfirmTx(tx, allowedMerchantIds, inboundId, orderId),
    );

    if (outcome.deliveryIdToEnqueue) {
      await this.queue.enqueueWebhookDelivery(outcome.deliveryIdToEnqueue).catch(() => undefined);
    }
    for (const delId of outcome.outboxDeliveryIds) {
      await this.queue.enqueueWebhookDelivery(delId, 0, true).catch(() => undefined);
    }
    if (outcome.paymentLinkPublicId && this.redis) {
      await this.redis.publishPaymentLinkStatus(outcome.paymentLinkPublicId, 'paid').catch(() => undefined);
    }

    await this.audit.log({
      actorUserId: admin.userId,
      merchantId: outcome.merchantId,
      action: 'unmatched.confirm',
      entity: 'inbound_message',
      entityId: outcome.inboundId,
      before: { match_status: outcome.beforeInboundStatus, order_status: outcome.beforeOrderStatus },
      after: {
        match_status: 'matched',
        order_id: outcome.orderId,
        order_status: 'paid',
        parsed_amount_rial: outcome.parsedAmountRial,
        order_total_amount_rial: outcome.orderTotalRial,
      },
      ip,
    });

    return {
      ok: true,
      inbound_id: outcome.inboundId,
      order_id: outcome.orderId,
      match_status: 'matched',
    };
  }

  async ignore(
    admin: AdminAuthContext,
    inboundId: string,
    reason: string | undefined,
    ip: string,
  ) {
    const before = await this.repo.findById(inboundId);
    if (!before) {
      throw new AppProblemException({
        status: HttpStatus.NOT_FOUND,
        code: ERROR_CODES.NOT_FOUND,
        title: 'Inbound Message Not Found',
        detail: 'Inbound message does not exist',
      });
    }

    await this.tenancy.resolveMerchantScope(
      before.merchantId,
      admin.memberships.map((m) => m.merchantId),
    );

    const updated = await this.repo.markIgnored(inboundId, reason);
    if (!updated) {
      throw new AppProblemException({
        status: HttpStatus.CONFLICT,
        code: ERROR_CODES.CONFLICT,
        title: 'Invalid Inbound State',
        detail: 'A message already matched to an order cannot be ignored',
      });
    }
    await this.audit.log({
      actorUserId: admin.userId,
      merchantId: before.merchantId,
      action: 'unmatched.ignore',
      entity: 'inbound_message',
      entityId: inboundId,
      before: { match_status: before.matchStatus, failure_reason: before.failureReason },
      after: {
        match_status: updated.matchStatus,
        failure_reason: updated.failureReason,
        ...(reason?.trim() ? { note: reason.trim() } : {}),
      },
      ip,
    });

    return { ok: true, inbound_id: inboundId, match_status: 'ignored' };
  }
}
