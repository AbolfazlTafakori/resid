import { HttpStatus, Injectable, Optional } from '@nestjs/common';
import { paymentLinks } from '@resid/db';
import { bigIntRialToSafeNumber, ERROR_CODES } from '@resid/shared';
import { and, eq } from 'drizzle-orm';
import { AppProblemException } from '../../common/errors/problem.exception';
import { recordOutboxEventInTx } from '../../common/events/outbox-event.util';
import { buildOrderPaidWebhookPayload } from '../../common/orders/order-paid-webhook.util';
import { RedisService } from '../../common/redis/redis.service';
import { TenancyService } from '../../common/tenancy/tenancy.service';
import type { AdminAuthContext } from '../../common/types/auth.types';
import { QueueService } from '../../worker/queue.service';
import { AuditService } from '../audit/audit.service';
import type { UnmatchedQueryInput } from './unmatched.dto';
import { UnmatchedRepository, type UnmatchedTx } from './unmatched.repository';

function extractParsedAmountRial(parsed: unknown): number | null {
  if (!parsed || typeof parsed !== 'object' || !('amountRial' in parsed)) {
    return null;
  }
  const amt = (parsed as Record<string, unknown>).amountRial;
  return typeof amt === 'number' && Number.isInteger(amt) && amt > 0 ? amt : null;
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

  private async buildCandidateMap(
    items: Awaited<ReturnType<UnmatchedRepository['findPaginated']>>['items'],
  ) {
    const parsedAmounts: Array<{ merchantId: string; amount: bigint }> = [];
    for (const item of items) {
      const amt = extractParsedAmountRial(item.parsed);
      if (amt !== null) parsedAmounts.push({ merchantId: item.merchantId, amount: BigInt(amt) });
    }
    const candidateRows = await this.repo.findCandidatePendingOrders(
      [...new Set(parsedAmounts.map((p) => p.merchantId))],
      [...new Set(parsedAmounts.map((p) => p.amount))],
    );
    const map = new Map<
      string,
      Array<{
        id: string;
        merchant_order_ref: string;
        total_amount_rial: number;
        card_id: string;
        expires_at: string;
      }>
    >();
    for (const c of candidateRows) {
      const key = `${c.merchantId}:${c.totalAmountRial.toString()}`;
      const bucket = map.get(key) ?? [];
      bucket.push({
        id: c.id,
        merchant_order_ref: c.merchantOrderRef,
        total_amount_rial: bigIntRialToSafeNumber(c.totalAmountRial),
        card_id: c.cardId,
        expires_at: c.expiresAt.toISOString(),
      });
      map.set(key, bucket);
    }
    return map;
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

    const candidateMap = await this.buildCandidateMap(result.items);

    return {
      items: result.items.map((m) => {
        const parsedAmt = extractParsedAmountRial(m.parsed);
        const candidateKey = parsedAmt ? `${m.merchantId}:${parsedAmt}` : null;
        return {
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
          candidate_orders: candidateKey ? (candidateMap.get(candidateKey) ?? []) : [],
        };
      }),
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

    const order = await this.repo.lockOrderForMerchant(tx, orderId, inbound.merchantId);
    if (!order) {
      throw new AppProblemException({
        status: HttpStatus.NOT_FOUND,
        code: ERROR_CODES.ORDER_NOT_FOUND,
        title: 'Order Not Found',
        detail: 'Target order does not exist for this merchant',
      });
    }
    if (order.status !== 'pending') {
      throw new AppProblemException({
        status: HttpStatus.CONFLICT,
        code: ERROR_CODES.ORDER_NOT_PENDING,
        title: 'Order Cannot Be Confirmed',
        detail: `Order must be pending to confirm (current status: "${order.status}")`,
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
        updatedAt: params.paidAt,
      })
      .where(and(eq(paymentLinks.orderId, params.order.id), eq(paymentLinks.status, 'pending')))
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
      merchantId: inbound.merchantId,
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

    const webhookUrl = await this.repo.findMerchantWebhookUrl(tx, inbound.merchantId);
    const delivery = webhookUrl
      ? await this.repo.insertWebhookDelivery(tx, {
          merchantId: inbound.merchantId,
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
      merchantId: inbound.merchantId,
      beforeInboundStatus: inbound.matchStatus,
      beforeOrderStatus: order.status,
      orderId: order.id,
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
      after: { match_status: 'matched', order_id: outcome.orderId, order_status: 'paid' },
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
    await this.audit.log({
      actorUserId: admin.userId,
      merchantId: before.merchantId,
      action: 'unmatched.ignore',
      entity: 'inbound_message',
      entityId: inboundId,
      before: { match_status: before.matchStatus, failure_reason: before.failureReason },
      after: {
        match_status: updated?.matchStatus ?? 'ignored',
        failure_reason: updated?.failureReason ?? null,
      },
      ip,
    });

    return { ok: true, inbound_id: inboundId, match_status: 'ignored' };
  }
}
