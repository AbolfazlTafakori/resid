import { Injectable } from '@nestjs/common';
import type { MatchedDeposit } from './duplicate-deposit';
import type { ExplainableOrder } from './explain-unmatched';
import type { MerchantCard } from './receiving-cards';
import {
  alerts,
  cards,
  deviceMerchants,
  devices,
  inboundMessages,
  merchants,
  orders,
  paymentLinks,
  plans,
  webhookDeliveries,
} from '@resid/db';
import {
  DUPLICATE_DEPOSIT_WINDOW_MINUTES,
  type MerchantSettings,
  type ParsedInboundData,
} from '@resid/shared';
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
  ne,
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
      cardIds: string[];
      totalAmountRial: bigint;
      /** Already clamped to the receipt time, so it is never in the future. */
      paymentTimeIso: string;
      /**
       * Grace window (minutes) subtracted from an order's reservation time. The matcher trusts
       * the device's SMS-receipt time (bank_ts); this grace absorbs clock skew and delivery delay.
       */
      graceMinutes?: number;
    },
  ) {
    const graceMinutes = Number.isFinite(params.graceMinutes) ? Number(params.graceMinutes) : 5;
    const openStatus = inArray(orders.status, ['pending', 'cooling']);
    const reservedBeforePayment = sql`${params.paymentTimeIso}::timestamptz >= ${orders.reservedAt} - (${graceMinutes} * interval '1 minute')`;
    const conditions: SQL[] = [
      eq(orders.totalAmountRial, params.totalAmountRial),
      inArray(orders.cardId, params.cardIds),
      openStatus,
      reservedBeforePayment,
    ];

    return tx
      .select()
      .from(orders)
      .where(and(...conditions))
      .for('update');
  }

  /**
   * Makes concurrent reports of one amount (SMS and app notification) take turns, so the second
   * one always sees what the first committed.
   */
  async lockDepositKey(tx: DbTx, merchantId: string, amountRial: bigint): Promise<void> {
    await this.lockDepositKeys(tx, [merchantId], amountRial);
  }

  /**
   * One lock per shop the phone carries, always in the same order, so two messages of the same amount
   * arriving at once are still settled one after the other and never deadlock against each other.
   */
  async lockDepositKeys(tx: DbTx, merchantIds: string[], amountRial: bigint): Promise<void> {
    for (const merchantId of [...merchantIds].sort()) {
      const key = `deposit:${merchantId}:${amountRial.toString()}`;
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${key}, 0))`);
    }
  }

  /** Inactive cards count too: money for an order made before a card was switched off still arrives. */
  async findMerchantCards(tx: DbTx, merchantId: string): Promise<MerchantCard[]> {
    return this.findCardsOfMerchants(tx, [merchantId]);
  }

  /**
   * Every merchant a phone relays for: the one it is paired with, plus any other the panel has added
   * to it. Returned sorted so callers that take locks take them in one order whatever the phone.
   */
  async findDeviceMerchantIds(tx: DbTx, deviceId: string, homeMerchantId: string): Promise<string[]> {
    const rows = await tx
      .select({ merchantId: deviceMerchants.merchantId })
      .from(deviceMerchants)
      .where(eq(deviceMerchants.deviceId, deviceId));
    const ids = new Set<string>([homeMerchantId, ...rows.map((row) => row.merchantId)]);
    return [...ids].sort();
  }

  /** The cards of every shop a phone carries — the set a message from it may be about. */
  async findCardsOfMerchants(tx: DbTx, merchantIds: string[]): Promise<MerchantCard[]> {
    if (merchantIds.length === 0) return [];
    return tx
      .select({
        id: cards.id,
        bankCode: cards.bankCode,
        cardNumberMasked: cards.cardNumberMasked,
        accountNumber: cards.accountNumber,
        sheba: cards.sheba,
        status: cards.status,
      })
      .from(cards)
      .where(and(inArray(cards.merchantId, merchantIds), isNull(cards.deletedAt)));
  }

  /** Which shop a card belongs to, so a message is filed under the shop whose account received it. */
  async findCardMerchantId(tx: DbTx, cardId: string): Promise<string | null> {
    const [row] = await tx
      .select({ merchantId: cards.merchantId })
      .from(cards)
      .where(eq(cards.id, cardId))
      .limit(1);
    return row?.merchantId ?? null;
  }

  async findMatchedDeposits(
    tx: DbTx,
    params: {
      merchantId: string;
      excludeInboundId: string;
      amountRial: bigint;
      paymentTimeIso: string;
    },
  ): Promise<MatchedDeposit[]> {
    const window = sql`(${DUPLICATE_DEPOSIT_WINDOW_MINUTES} * interval '1 minute')`;
    const priorTime = sql`least(${inboundMessages.bankTs}, ${inboundMessages.receivedAt})`;
    const rows = await tx
      .select({
        orderId: orders.id,
        merchantId: orders.merchantId,
        cardId: orders.cardId,
        deviceId: inboundMessages.deviceId,
        source: inboundMessages.source,
        body: inboundMessages.body,
        parsed: inboundMessages.parsed,
      })
      .from(inboundMessages)
      .innerJoin(orders, eq(inboundMessages.matchedOrderId, orders.id))
      // A matched message moves to the order's shop; its phone still tells whose account it was.
      .innerJoin(devices, eq(inboundMessages.deviceId, devices.id))
      .where(
        and(
          eq(devices.merchantId, params.merchantId),
          eq(inboundMessages.matchStatus, 'matched'),
          ne(inboundMessages.id, params.excludeInboundId),
          // A hand-confirmed message may carry no parsed amount; the order total stands in for it.
          sql`coalesce((${inboundMessages.parsed}->>'amountRial')::bigint, ${orders.totalAmountRial}) = ${params.amountRial.toString()}::bigint`,
          sql`${priorTime} BETWEEN ${params.paymentTimeIso}::timestamptz - ${window} AND ${params.paymentTimeIso}::timestamptz + ${window}`,
        ),
      );
    return rows.map(({ parsed, ...row }) => ({ ...row, reference: parsed?.reference ?? null }));
  }

  /** Orders on one card that can explain why an amount found no open order to pay. */
  async findOrdersForExplanation(
    tx: DbTx,
    params: { cardIds: string[]; amountRial: bigint; since: Date },
  ): Promise<ExplainableOrder[]> {
    const conditions: Array<SQL | undefined> = [
      inArray(orders.cardId, params.cardIds),
      or(
        and(
          eq(orders.totalAmountRial, params.amountRial),
          inArray(orders.status, ['cooling', 'expired', 'cancelled', 'paid', 'paid_review']),
          gte(orders.updatedAt, params.since),
        ),
        and(eq(orders.status, 'pending'), eq(orders.baseAmountRial, params.amountRial)),
      ),
    ];
    return tx.select().from(orders).where(and(...conditions));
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
    params: { cardId: string; totalAmountRial: bigint; windowStart: Date },
  ) {
    const conditions: SQL[] = [
      eq(orders.cardId, params.cardId),
      eq(orders.totalAmountRial, params.totalAmountRial),
      inArray(orders.status, ['paid', 'paid_review']),
      gte(orders.paidAt, params.windowStart),
    ];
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
      fromStatus: 'pending' | 'cooling';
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
          eq(orders.status, params.fromStatus),
        ),
      )
      .returning();
    return updated[0] ?? null;
  }

  async updateInboundStatus(
    tx: DbTx,
    params: {
      inboundId: string;
      matchStatus: 'matched' | 'unmatched' | 'ignored' | 'invalid' | 'reversed';
      parsed: ParsedInboundData | null;
      matchedOrderId: string | null;
      cardId?: string | null;
      /** The shop whose order the message is about, when that is not the phone's own shop. */
      merchantId?: string;
      failureReason: string | null;
    },
  ) {
    await tx
      .update(inboundMessages)
      .set({
        matchStatus: params.matchStatus,
        parsed: params.parsed,
        matchedOrderId: params.matchedOrderId,
        ...(params.cardId !== undefined ? { cardId: params.cardId } : {}),
        ...(params.merchantId !== undefined ? { merchantId: params.merchantId } : {}),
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

  async findDeviceMerchantId(tx: DbTx, deviceId: string) {
    const rows = await tx
      .select({ merchantId: devices.merchantId })
      .from(devices)
      .where(eq(devices.id, deviceId))
      .limit(1);
    return rows[0]?.merchantId ?? null;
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

  /** Open orders waiting on the merchant's cards, from every shop the reader may see. */
  async findPendingOrdersOnCardsOf(
    merchantId: string,
    allowedMerchantIds: string[],
    limit = 15,
  ) {
    return this.drizzle.db
      .select({
        order: orders,
        cardMasked: cards.cardNumberMasked,
        bankCode: cards.bankCode,
      })
      .from(orders)
      .innerJoin(cards, eq(orders.cardId, cards.id))
      .where(
        and(
          eq(cards.merchantId, merchantId),
          inArray(orders.merchantId, allowedMerchantIds),
          eq(orders.status, 'pending'),
        ),
      )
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
