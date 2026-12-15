import { Injectable } from '@nestjs/common';
import {
  alerts,
  cards,
  inboundMessages,
  merchants,
  orders,
  paymentLinks,
  plans,
  webhookDeliveries,
} from '@resid/db';
import { type MerchantSettings, normalizeDigits, type ParsedInboundData } from '@resid/shared';
import {
  and,
  count,
  desc,
  eq,
  gte,
  ilike,
  inArray,
  isNull,
  lte,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import { DrizzleService } from '../../common/db/drizzle.service';
import { executePaginatedQuery } from '../../common/db/pagination.util';
import type { ResidDatabase } from '@resid/db';

export type DbTx = Parameters<Parameters<ResidDatabase['transaction']>[0]>[0];

@Injectable()
export class IngestRepository {
  constructor(private readonly drizzle: DrizzleService) {}

  async runInTransaction<T>(fn: (tx: DbTx) => Promise<T>): Promise<T> {
    return this.drizzle.db.transaction(fn);
  }

  async tryInsertNewInbound(
    tx: DbTx,
    params: {
      merchantId: string;
      deviceId: string;
      cardId: string;
      source: 'sms' | 'notification';
      dedupeHash: string;
      sender: string;
      packageName: string | null;
      body: string;
      bankTs: Date;
      receivedAt: Date;
    },
  ) {
    const inserted = await tx
      .insert(inboundMessages)
      .values({
        merchantId: params.merchantId,
        deviceId: params.deviceId,
        cardId: params.cardId,
        source: params.source,
        dedupeHash: params.dedupeHash,
        sender: params.sender,
        packageName: params.packageName,
        body: params.body,
        bankTs: params.bankTs,
        receivedAt: params.receivedAt,
        matchStatus: 'new',
      })
      .onConflictDoNothing({ target: inboundMessages.dedupeHash })
      .returning();
    return inserted[0] ?? null;
  }

  async findByDedupeHash(tx: DbTx, dedupeHash: string) {
    const rows = await tx
      .select()
      .from(inboundMessages)
      .where(eq(inboundMessages.dedupeHash, dedupeHash))
      .limit(1);
    return rows[0] ?? null;
  }

  async lockCandidateOrders(
    tx: DbTx,
    params: {
      merchantId: string;
      cardId?: string | null;
      totalAmountRial: bigint;
      bankTsIso: string;
      cardLast4?: string;
      /**
       * Grace window (minutes) subtracted from an order's reservation time. The matcher trusts
       * the device's SMS-receipt time (bank_ts); this grace absorbs clock skew and delivery delay.
       */
      graceMinutes?: number;
    },
  ) {
    const graceMinutes = Number.isFinite(params.graceMinutes) ? Number(params.graceMinutes) : 5;
    if (params.cardLast4 && params.cardLast4.length === 4) {
      const rows = await tx
        .select({
          order: orders,
          cardMasked: cards.cardNumberMasked,
        })
        .from(orders)
        .innerJoin(cards, eq(orders.cardId, cards.id))
        .where(
          and(
            eq(orders.merchantId, params.merchantId),
            eq(orders.totalAmountRial, params.totalAmountRial),
            eq(orders.status, 'pending'),
            isNull(cards.deletedAt),
            sql`${params.bankTsIso}::timestamptz >= ${orders.reservedAt} - (${graceMinutes} * interval '1 minute') AND ${params.bankTsIso}::timestamptz <= now()`,
          ),
        )
        .for('update', { of: orders });

      const byLast4 = rows
        .filter((r) => {
          const digits = normalizeDigits(r.cardMasked).replace(/\D/g, '');
          return digits.slice(-4) === params.cardLast4;
        })
        .map((r) => r.order);

      if (byLast4.length > 0) {
        return byLast4;
      }

      if (params.cardId) {
        // Fall back to device-bound card when no pending order matches parsed card_last4
        return rows.filter((r) => r.order.cardId === params.cardId).map((r) => r.order);
      }
      return rows.map((r) => r.order);
    }

    const conditions: SQL[] = [
      eq(orders.merchantId, params.merchantId),
      eq(orders.totalAmountRial, params.totalAmountRial),
      eq(orders.status, 'pending'),
      sql`${params.bankTsIso}::timestamptz >= ${orders.reservedAt} - (${graceMinutes} * interval '1 minute') AND ${params.bankTsIso}::timestamptz <= now()`,
    ];
    if (params.cardId) {
      conditions.push(eq(orders.cardId, params.cardId));
    }

    return tx
      .select()
      .from(orders)
      .where(and(...conditions))
      .for('update');
  }

  async findAutoConfirmLimits(
    tx: DbTx,
    merchantId: string,
  ): Promise<{ planLimit: bigint | null; settings: MerchantSettings }> {
    const dbTx = tx as unknown as { select?: typeof tx.select };
    if (typeof dbTx.select !== 'function') {
      return { planLimit: null, settings: {} };
    }
    const rows = await tx
      .select({
        planLimit: plans.autoConfirmLimitRial,
        settings: merchants.settings,
      })
      .from(merchants)
      .leftJoin(plans, eq(merchants.planId, plans.id))
      .where(eq(merchants.id, merchantId))
      .limit(1);
    return {
      planLimit: rows[0]?.planLimit ?? null,
      settings: rows[0]?.settings ?? {},
    };
  }

  async insertPaidReviewAlertInTx(
    tx: DbTx,
    params: { merchantId: string; orderId: string; orderRef: string; totalAmountRial: bigint },
  ) {
    const dbTx = tx as unknown as { insert?: typeof tx.insert };
    if (typeof dbTx.insert !== 'function') return;
    await tx.insert(alerts).values({
      merchantId: params.merchantId,
      rule: 'unmatched_waiting',
      severity: 'warning',
      entityId: params.orderId,
      dedupeKey: `paid_review:${params.orderId}`,
      title: 'سفارش بالای سقف تأیید خودکار',
      message: `سفارش ${params.orderRef} به مبلغ ${params.totalAmountRial.toString()} ریال نیازمند تأیید دستی است.`,
      metadata: {
        order_id: params.orderId,
        merchant_order_ref: params.orderRef,
        total_amount_rial: Number(params.totalAmountRial),
      },
    });
  }

  /**
   * Locks the most recent still-paid order on the same card whose total matches a reversal amount,
   * within the clawback window, so a bounced deposit can be flagged instead of staying settled.
   */
  async lockReversiblePaidOrder(
    tx: DbTx,
    params: {
      merchantId: string;
      cardId?: string | null;
      totalAmountRial: bigint;
      windowStart: Date;
    },
  ) {
    const conditions: SQL[] = [
      eq(orders.merchantId, params.merchantId),
      eq(orders.totalAmountRial, params.totalAmountRial),
      inArray(orders.status, ['paid', 'paid_review']),
      gte(orders.paidAt, params.windowStart),
    ];
    if (params.cardId) {
      conditions.push(eq(orders.cardId, params.cardId));
    }
    const rows = await tx
      .select()
      .from(orders)
      .where(and(...conditions))
      .orderBy(desc(orders.paidAt))
      .limit(1)
      .for('update');
    return rows[0] ?? null;
  }

  async markOrderReversed(
    tx: DbTx,
    params: { orderId: string; merchantId: string; now: Date },
  ) {
    const updated = await tx
      .update(orders)
      .set({ status: 'reversed', updatedAt: params.now })
      .where(
        and(
          eq(orders.id, params.orderId),
          eq(orders.merchantId, params.merchantId),
          inArray(orders.status, ['paid', 'paid_review']),
        ),
      )
      .returning();
    return updated[0] ?? null;
  }

  async reverseLinkedPaymentLinkInTx(
    tx: DbTx,
    params: { orderId: string; now: Date },
  ) {
    const dbTx = tx as unknown as { update?: typeof tx.update };
    if (typeof dbTx.update !== 'function') return null;
    const updated = await tx
      .update(paymentLinks)
      .set({ status: 'reversed', updatedAt: params.now })
      .where(
        and(
          eq(paymentLinks.orderId, params.orderId),
          inArray(paymentLinks.status, ['paid', 'paid_review']),
        ),
      )
      .returning({ publicId: paymentLinks.publicId, orderRef: paymentLinks.orderRef });
    return updated[0] ?? null;
  }

  async insertReversalAlertInTx(
    tx: DbTx,
    params: {
      merchantId: string;
      orderId: string | null;
      orderRef: string | null;
      totalAmountRial: bigint;
      dedupeSuffix: string;
    },
  ) {
    const dbTx = tx as unknown as { insert?: typeof tx.insert };
    if (typeof dbTx.insert !== 'function') return;
    await tx.insert(alerts).values({
      merchantId: params.merchantId,
      rule: 'payment_reversed',
      severity: 'critical',
      entityId: params.orderId,
      dedupeKey: `payment_reversed:${params.dedupeSuffix}`,
      title: params.orderId ? 'برگشت واریز سفارش پرداخت‌شده' : 'برگشت واریز بدون سفارش متناظر',
      message: params.orderId
        ? `واریز سفارش ${params.orderRef ?? params.orderId} به مبلغ ${params.totalAmountRial.toString()} ریال برگشت خورد و سفارش به وضعیت «برگشت‌خورده» منتقل شد.`
        : `پیام برگشت واریز به مبلغ ${params.totalAmountRial.toString()} ریال دریافت شد اما سفارش پرداخت‌شدهٔ متناظری یافت نشد. بررسی دستی لازم است.`,
      metadata: {
        order_id: params.orderId,
        merchant_order_ref: params.orderRef,
        total_amount_rial: Number(params.totalAmountRial),
      },
    });
  }

  async markOrderPaid(
    tx: DbTx,
    params: {
      orderId: string;
      merchantId: string;
      inboundId: string;
      paidAt: Date;
      targetStatus?: 'paid' | 'paid_review';
    },
  ) {
    const updated = await tx
      .update(orders)
      .set({
        status: params.targetStatus ?? 'paid',
        paidAt: params.paidAt,
        matchedInboundId: params.inboundId,
        updatedAt: params.paidAt,
      })
      .where(
        and(
          eq(orders.id, params.orderId),
          eq(orders.merchantId, params.merchantId),
          eq(orders.status, 'pending'),
        ),
      )
      .returning();
    return updated[0] ?? null;
  }

  async updateInboundStatus(
    tx: DbTx,
    params: {
      inboundId: string;
      matchStatus: 'matched' | 'unmatched' | 'invalid' | 'reversed';
      parsed: ParsedInboundData | null;
      matchedOrderId: string | null;
      cardId?: string;
      failureReason: string | null;
    },
  ) {
    await tx
      .update(inboundMessages)
      .set({
        matchStatus: params.matchStatus,
        parsed: params.parsed,
        matchedOrderId: params.matchedOrderId,
        ...(params.cardId ? { cardId: params.cardId } : {}),
        failureReason: params.failureReason,
        updatedAt: new Date(),
      })
      .where(eq(inboundMessages.id, params.inboundId));
  }

  async findMerchantWebhookUrl(tx: DbTx, merchantId: string) {
    const rows = await tx
      .select({ webhookUrl: merchants.webhookUrl })
      .from(merchants)
      .where(eq(merchants.id, merchantId))
      .limit(1);
    return rows[0]?.webhookUrl ?? null;
  }

  async findById(id: string) {
    const rows = await this.drizzle.db
      .select()
      .from(inboundMessages)
      .where(eq(inboundMessages.id, id))
      .limit(1);
    return rows[0] ?? null;
  }

  async lockInboundById(tx: DbTx, id: string) {
    const rows = await tx
      .select()
      .from(inboundMessages)
      .where(eq(inboundMessages.id, id))
      .for('update')
      .limit(1);
    return rows[0] ?? null;
  }

  async findCardBankCode(cardId: string | null) {
    if (!cardId) return null;
    const rows = await this.drizzle.db
      .select({ bankCode: cards.bankCode })
      .from(cards)
      .where(eq(cards.id, cardId))
      .limit(1);
    return rows[0]?.bankCode ?? null;
  }

  async findPendingOrdersForMerchant(merchantId: string, limit = 15) {
    return this.drizzle.db
      .select({
        order: orders,
        cardMasked: cards.cardNumberMasked,
        bankCode: cards.bankCode,
      })
      .from(orders)
      .innerJoin(cards, eq(orders.cardId, cards.id))
      .where(and(eq(orders.merchantId, merchantId), eq(orders.status, 'pending')))
      .orderBy(desc(orders.reservedAt))
      .limit(limit);
  }

  async createWebhookDelivery(
    tx: DbTx,
    params: {
      merchantId: string;
      orderId: string;
      event: string;
      payload: Record<string, unknown>;
    },
  ) {
    const inserted = await tx
      .insert(webhookDeliveries)
      .values({
        merchantId: params.merchantId,
        orderId: params.orderId,
        event: params.event,
        payload: params.payload,
        status: 'pending',
      })
      .returning();
    return inserted[0] ?? null;
  }

  async findPaginated(params: {
    allowedMerchantIds: string[];
    merchantId?: string;
    matchStatus?: 'new' | 'matched' | 'unmatched' | 'ignored' | 'invalid' | 'reversed';
    source?: 'sms' | 'notification';
    search?: string;
    from?: Date;
    to?: Date;
    page: number;
    limit: number;
    exportAll?: boolean;
  }) {
    const conditions: SQL[] = [];
    if (params.merchantId) {
      conditions.push(eq(inboundMessages.merchantId, params.merchantId));
    } else if (params.allowedMerchantIds.length > 0) {
      conditions.push(inArray(inboundMessages.merchantId, params.allowedMerchantIds));
    } else {
      return { items: [], total: 0 };
    }

    if (params.matchStatus) {
      conditions.push(eq(inboundMessages.matchStatus, params.matchStatus));
    }
    if (params.source) {
      conditions.push(eq(inboundMessages.source, params.source));
    }
    if (params.from) {
      conditions.push(gte(inboundMessages.receivedAt, params.from));
    }
    if (params.to) {
      conditions.push(lte(inboundMessages.receivedAt, params.to));
    }
    if (params.search) {
      const pattern = `%${params.search}%`;
      const cond = or(
        ilike(inboundMessages.body, pattern),
        ilike(inboundMessages.sender, pattern),
      );
      if (cond) conditions.push(cond);
    }

    const whereClause = and(...conditions);
    return executePaginatedQuery({
      page: params.page,
      limit: params.limit,
      exportAll: params.exportAll,
      runTotal: () =>
        this.drizzle.db.select({ count: count() }).from(inboundMessages).where(whereClause),
      runRows: (offset, limit) =>
        this.drizzle.db
          .select()
          .from(inboundMessages)
          .where(whereClause)
          .orderBy(desc(inboundMessages.receivedAt))
          .limit(limit)
          .offset(offset),
    });
  }
}
