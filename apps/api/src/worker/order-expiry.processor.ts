import { Injectable, Optional } from '@nestjs/common';
import { merchants, orders, paymentLinks, webhookDeliveries } from '@resid/db';
import { bigIntRialToSafeNumber } from '@resid/shared';
import { and, eq, inArray, lte, or } from 'drizzle-orm';
import { DrizzleService } from '../common/db/drizzle.service';
import { recordOutboxEventInTx } from '../common/events/outbox-event.util';
import { PinoLoggerService } from '../common/logger/pino-logger.service';
import { RedisService } from '../common/redis/redis.service';
import { QueueService } from './queue.service';

type OrderTx = Parameters<Parameters<DrizzleService['db']['transaction']>[0]>[0];

interface ExpirySideEffects {
  movedToCooling: number;
  movedToExpired: number;
  cooldownRequeues: Array<{ orderId: string; delayMs: number }>;
  webhookDeliveryIds: string[];
  outboxDeliveryIds: string[];
  expiredLinkPublicIds: string[];
}

@Injectable()
export class OrderExpiryProcessor {
  constructor(
    private readonly drizzle: DrizzleService,
    private readonly queue: QueueService,
    private readonly logger: PinoLoggerService,
    @Optional() private readonly redis?: RedisService,
  ) {}

  private async insertExpiredWebhookInTx(
    tx: OrderTx,
    order: typeof orders.$inferSelect,
    now: Date,
  ): Promise<string | null> {
    const merchantRows = await tx
      .select({ webhookUrl: merchants.webhookUrl })
      .from(merchants)
      .where(eq(merchants.id, order.merchantId))
      .limit(1);
    if (!merchantRows[0]?.webhookUrl) return null;

    const inserted = await tx
      .insert(webhookDeliveries)
      .values({
        merchantId: order.merchantId,
        orderId: order.id,
        event: 'order.expired',
        status: 'pending',
        payload: {
          event: 'order.expired',
          order_id: order.id,
          merchant_order_ref: order.merchantOrderRef,
          total_amount_rial: bigIntRialToSafeNumber(order.totalAmountRial),
          expired_at: now.toISOString(),
        },
      })
      .returning({ id: webhookDeliveries.id });
    return inserted[0]?.id ?? null;
  }

  private async expireLinkedPaymentLinkInTx(
    tx: OrderTx,
    row: typeof orders.$inferSelect,
    now: Date,
    effects: ExpirySideEffects,
  ): Promise<void> {
    const updatedLinks = await tx
      .update(paymentLinks)
      .set({ status: 'expired', expiredAt: now, updatedAt: now })
      .where(and(eq(paymentLinks.orderId, row.id), eq(paymentLinks.status, 'pending')))
      .returning({ publicId: paymentLinks.publicId, orderRef: paymentLinks.orderRef });

    for (const pl of updatedLinks) {
      effects.expiredLinkPublicIds.push(pl.publicId);
      const outbox = await recordOutboxEventInTx(tx, {
        merchantId: row.merchantId,
        paymentLinkId: pl.publicId,
        orderId: row.id,
        event: 'payment_link.expired',
        createdAt: now,
        data: {
          payment_link_id: pl.publicId,
          order_ref: pl.orderRef,
          total_rial: bigIntRialToSafeNumber(row.totalAmountRial),
          status: 'expired',
        },
      });
      effects.outboxDeliveryIds.push(...outbox.deliveryIds);
    }
  }

  private async applyTransitionInTx(
    tx: OrderTx,
    row: typeof orders.$inferSelect,
    now: Date,
    effects: ExpirySideEffects,
  ): Promise<void> {
    if (row.status === 'pending' && row.expiresAt <= now) {
      const targetStatus = row.cooldownUntil > now ? ('cooling' as const) : ('expired' as const);
      await tx.update(orders).set({ status: targetStatus, updatedAt: now }).where(eq(orders.id, row.id));
      if (targetStatus === 'cooling') {
        effects.movedToCooling++;
        effects.cooldownRequeues.push({
          orderId: row.id,
          delayMs: Math.max(0, row.cooldownUntil.getTime() - now.getTime()) + 500,
        });
      } else {
        effects.movedToExpired++;
      }
      const deliveryId = await this.insertExpiredWebhookInTx(tx, row, now);
      if (deliveryId) effects.webhookDeliveryIds.push(deliveryId);
      await this.expireLinkedPaymentLinkInTx(tx, row, now, effects);
      return;
    }

    if (row.status === 'cooling' && row.cooldownUntil <= now) {
      await tx.update(orders).set({ status: 'expired', updatedAt: now }).where(eq(orders.id, row.id));
      effects.movedToExpired++;
    }
  }

  private async dispatchPostCommitEffects(effects: ExpirySideEffects): Promise<void> {
    for (const item of effects.cooldownRequeues) {
      await this.queue.enqueueOrderExpiry(item.orderId, item.delayMs).catch(() => undefined);
    }
    for (const deliveryId of effects.webhookDeliveryIds) {
      await this.queue.enqueueWebhookDelivery(deliveryId).catch(() => undefined);
    }
    for (const deliveryId of effects.outboxDeliveryIds) {
      await this.queue.enqueueWebhookDelivery(deliveryId, 0, true).catch(() => undefined);
    }
    if (this.redis) {
      for (const publicId of effects.expiredLinkPublicIds) {
        await this.redis.publishPaymentLinkStatus(publicId, 'expired').catch(() => undefined);
      }
    }
    if (effects.movedToCooling > 0 || effects.movedToExpired > 0) {
      this.logger.info(
        { movedToCooling: effects.movedToCooling, movedToExpired: effects.movedToExpired },
        'order_expiry_sweep',
      );
    }
  }

  private async runExpiryTransaction(
    work: (tx: OrderTx, effects: ExpirySideEffects) => Promise<void>,
  ): Promise<{ movedToCooling: number; movedToExpired: number }> {
    const effects: ExpirySideEffects = {
      movedToCooling: 0,
      movedToExpired: 0,
      cooldownRequeues: [],
      webhookDeliveryIds: [],
      outboxDeliveryIds: [],
      expiredLinkPublicIds: [],
    };
    await this.drizzle.db.transaction((tx) => work(tx, effects));
    await this.dispatchPostCommitEffects(effects);
    return { movedToCooling: effects.movedToCooling, movedToExpired: effects.movedToExpired };
  }

  /**
   * Transitions a single order out of `pending` or `cooling` inside a `SELECT ... FOR UPDATE`
   * transaction so concurrent auto-match payments at T+29:59 cannot be overwritten.
   */
  async expireOrderById(orderId: string, now: Date = new Date()): Promise<{
    movedToCooling: number;
    movedToExpired: number;
  }> {
    return this.runExpiryTransaction(async (tx, effects) => {
      const rows = await tx.select().from(orders).where(eq(orders.id, orderId)).for('update');
      const row = rows[0];
      if (!row || (row.status !== 'pending' && row.status !== 'cooling')) return;
      await this.applyTransitionInTx(tx, row, now, effects);
    });
  }

  /**
   * Sweeps all due pending/cooling orders using `FOR UPDATE SKIP LOCKED` inside a transaction
   * and re-checks status before updating so active payment matches win cleanly.
   */
  async processExpiries(now: Date = new Date()): Promise<{
    movedToCooling: number;
    movedToExpired: number;
  }> {
    return this.runExpiryTransaction(async (tx, effects) => {
      const dueRows = await tx
        .select()
        .from(orders)
        .where(
          or(
            and(eq(orders.status, 'pending'), lte(orders.expiresAt, now)),
            and(inArray(orders.status, ['cooling']), lte(orders.cooldownUntil, now)),
          ),
        )
        .for('update', { skipLocked: true });

      for (const row of dueRows) {
        await this.applyTransitionInTx(tx, row, now, effects);
      }
    });
  }
}
