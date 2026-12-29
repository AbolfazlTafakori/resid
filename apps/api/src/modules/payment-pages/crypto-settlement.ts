import { ConflictException } from '@nestjs/common';
import {
  auditLog,
  cryptoDeposits,
  merchants,
  orders,
  webhookDeliveries,
  webhookEndpoints,
} from '@resid/db';
import { bigIntRialToSafeNumber } from '@resid/shared';
import { and, eq, isNotNull, isNull } from 'drizzle-orm';
import type { DrizzleService } from '../../common/db/drizzle.service';
import { recordOutboxEventInTx, type OutboxTx } from '../../common/events/outbox-event.util';
import type { OrderEffectsService } from '../../worker/order-effects.service';
import { displayAmount } from './crypto-policy';

type Decision = { id: string; status: 'approved' | 'held'; note: string };

function paymentDetails(d: typeof cryptoDeposits.$inferSelect) {
  if (!d.txid) throw new ConflictException();
  return {
    asset: d.asset,
    network: d.network,
    amount: displayAmount(d.amountAtomic, d.decimals),
    txid: d.txid,
  };
}

async function createPaidOrder(tx: OutboxTx, d: typeof cryptoDeposits.$inferSelect, now: Date) {
  const merchantId = d.merchantId;
  const crypto = paymentDetails(d);
  const orderRef = 'crypto:' + d.id;
  const [order] = await tx
    .insert(orders)
    .values({
      merchantId,
      cryptoDepositId: d.id,
      merchantOrderRef: orderRef,
      baseAmountRial: d.grossRial,
      code: 0,
      totalAmountRial: d.grossRial,
      feeRial: d.grossRial - d.netRial,
      netRial: d.netRial,
      reservedAt: d.createdAt,
      expiresAt: d.expiresAt,
      cooldownUntil: d.expiresAt,
      paidAt: now,
      status: 'paid',
      metadata: {
        payment_page_id: d.pageId,
        crypto_deposit_id: d.id,
        payment_method: 'crypto',
        crypto,
      },
    })
    .returning({ id: orders.id });
  if (!order) throw new ConflictException();
  const orderId = order.id;
  const total = bigIntRialToSafeNumber(d.grossRial);
  const event = await recordOutboxEventInTx(tx, {
    merchantId,
    orderId,
    paymentLinkId: null,
    event: 'order.paid',
    createdAt: now,
    allowLegacyFallback: false,
    data: {
      payment_link_id: null,
      payment_page_id: d.pageId,
      order_id: orderId,
      order_ref: orderRef,
      total_rial: total,
      status: 'paid',
      paid_at: now.toISOString(),
      inbound_source: 'crypto',
      inbound_id: d.id,
      crypto,
    },
  });
  const legacyId = event.deliveryIds.length
    ? undefined
    : await legacyOrderDelivery(tx, d, orderId, crypto, now);
  return { orderId, deliveryIds: event.deliveryIds, legacyId };
}

async function legacyOrderDelivery(
  tx: OutboxTx,
  d: typeof cryptoDeposits.$inferSelect,
  orderId: string,
  crypto: Record<string, string>,
  now: Date,
) {
  const merchantId = d.merchantId;
  const total = bigIntRialToSafeNumber(d.grossRial);
  const orderRef = 'crypto:' + d.id;
  // A legacy target uses a different signature and a flat order.paid payload.
  // Never bypass endpoint subscriptions by falling back when endpoints exist.
  const [legacy] = await tx
    .select({ url: merchants.webhookUrl })
    .from(merchants)
    .leftJoin(webhookEndpoints, eq(webhookEndpoints.merchantId, merchants.id))
    .where(and(eq(merchants.id, merchantId), isNull(webhookEndpoints.id)))
    .limit(1);
  let legacyId: string | undefined;
  if (legacy?.url) {
    const [delivery] = await tx
      .insert(webhookDeliveries)
      .values({
        merchantId,
        orderId,
        event: 'order.paid',
        payload: {
          event: 'order.paid',
          order_id: orderId,
          merchant_order_ref: orderRef,
          total_amount_rial: total,
          base_amount_rial: total,
          code: 0,
          card_id: null,
          matched_inbound_id: null,
          manual_confirmation: true,
          payment_method: 'crypto',
          crypto_deposit_id: d.id,
          payment_page_id: d.pageId,
          crypto,
          paid_at: now.toISOString(),
        },
      })
      .returning({ id: webhookDeliveries.id });
    legacyId = delivery?.id;
  }
  return legacyId;
}

export async function settleDeposit(
  store: DrizzleService,
  effects: OrderEffectsService,
  merchantId: string,
  user: string,
  decision: Decision,
) {
  const { id, status, note } = decision;
  const outcome = await store.db.transaction(async (tx) => {
    const now = new Date();
    // The conditional update locks this deposit. A competing reviewer cannot also win.
    const [d] = await tx
      .update(cryptoDeposits)
      .set({ status, reviewNote: note, reviewedBy: user, reviewedAt: now })
      .where(
        and(
          eq(cryptoDeposits.id, id),
          eq(cryptoDeposits.merchantId, merchantId),
          eq(cryptoDeposits.status, 'review'),
          isNotNull(cryptoDeposits.txid),
          isNotNull(cryptoDeposits.authorizedBy),
        ),
      )
      .returning();
    if (!d) throw new ConflictException();
    const paid = status === 'approved' ? await createPaidOrder(tx, d, now) : null;
    await tx.insert(auditLog).values({
      merchantId,
      actorUserId: user,
      action: 'crypto.review',
      entity: 'crypto_deposit',
      entityId: id,
      before: { status: 'review' },
      after: { status, orderId: paid?.orderId ?? null },
    });
    return paid;
  });
  if (!outcome) return { status };
  await effects.enqueueCryptoWebhooks(outcome.deliveryIds, outcome.legacyId);
  effects.recordOrderPaid(merchantId);
  return { status, order_id: outcome.orderId };
}
