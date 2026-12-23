import { Injectable } from '@nestjs/common';
import {
  bankSenders,
  cards,
  cardShares,
  devices,
  inboundMessages,
  merchants,
  orders,
  plans,
  webhookDeliveries,
} from '@resid/db';
import { DEVICE_HEALTH_OFFLINE_SECONDS, type OrderStatus } from '@resid/shared';
import {
  and,
  asc,
  count,
  desc,
  eq,
  exists,
  gt,
  gte,
  ilike,
  inArray,
  isNotNull,
  isNull,
  lte,
  ne,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { DrizzleService } from '../../common/db/drizzle.service';
import { combineConditions, executePaginatedQuery } from '../../common/db/pagination.util';
import { createEmptyOrderSummary, fetchAndBuildOrderSummary } from './orders-summary.helper';

/**
 * A total is held on its card while an order for it is open, whichever shop the order belongs to,
 * and for a while after it closed. That includes cancelled orders: money sent just before the cancel
 * may arrive later and must not confirm somebody else's order. `pending`/`cooling` are listed here
 * too: a reservation racing a match still sees the old status and must stay blocked.
 */
function heldTotalCondition(params: { cardId: string; reuseWindowMs: number }) {
  const heldSince = new Date(Date.now() - params.reuseWindowMs).toISOString();
  return sql`${orders.cardId} = ${params.cardId} AND (
    ${orders.status} IN ('pending', 'cooling') OR (
      ${orders.status} IN ('paid', 'paid_review', 'reversed', 'cancelled')
      AND coalesce(${orders.paidAt}, ${orders.updatedAt}) > ${heldSince}::timestamptz
    )
  )`;
}

@Injectable()
export class OrdersRepository {
  constructor(private readonly drizzle: DrizzleService) {}

  async runInTransaction<T>(fn: (tx: Parameters<Parameters<DrizzleService['db']['transaction']>[0]>[0]) => Promise<T>): Promise<T> {
    return this.drizzle.db.transaction(fn);
  }

  async findMerchantPlanFeeAndBounds(merchantId: string) {
    const rows = await this.drizzle.db
      .select({
        feePercent: plans.feePercent,
        minAmountRial: plans.minAmountRial,
        maxAmountRial: plans.maxAmountRial,
        planActive: plans.active,
      })
      .from(merchants)
      .leftJoin(plans, eq(merchants.planId, plans.id))
      .where(and(eq(merchants.id, merchantId), isNull(merchants.deletedAt)))
      .limit(1);
    return rows[0] ?? null;
  }

  /** An active card that is the merchant's own or is shared with it. */
  private isUsableBy(merchantId: string): SQL | undefined {
    const sharedWithMerchant = this.drizzle.db
      .select({ cardId: cardShares.cardId })
      .from(cardShares)
      // A suspended owner's phone is turned away, so nobody would confirm payments on its cards.
      .innerJoin(merchants, eq(merchants.id, cards.merchantId))
      .where(
        and(
          eq(cardShares.cardId, cards.id),
          eq(cardShares.merchantId, merchantId),
          eq(merchants.status, 'active'),
          isNull(merchants.deletedAt),
        ),
      );
    return and(
      or(eq(cards.merchantId, merchantId), exists(sharedWithMerchant)),
      eq(cards.status, 'active'),
      isNull(cards.deletedAt),
    );
  }

  async findActiveCard(merchantId: string, cardId: string) {
    const rows = await this.drizzle.db
      .select()
      .from(cards)
      .where(and(this.isUsableBy(merchantId), eq(cards.id, cardId)))
      .limit(1);
    return rows[0] ?? null;
  }

  /**
   * True when an online phone hears about deposits to this card: it is paired with the card, or it
   * receives the SMS of the card's bank and the deposit can be told apart from its own card's.
   */
  private isWatchedByOnlinePhone(): SQL {
    const onlineSince = new Date(Date.now() - DEVICE_HEALTH_OFFLINE_SECONDS * 1000);
    const phoneCard = alias(cards, 'phone_card');
    const phoneHearsBank = exists(
      this.drizzle.db
        .select({ id: inboundMessages.id })
        .from(inboundMessages)
        .innerJoin(bankSenders, sql`lower(${inboundMessages.sender}) = lower(${bankSenders.sender})`)
        .where(
          and(eq(inboundMessages.deviceId, devices.id), eq(bankSenders.bankCode, cards.bankCode)),
        ),
    );
    return exists(
      this.drizzle.db
        .select({ id: devices.id })
        .from(devices)
        .innerJoin(phoneCard, eq(devices.cardId, phoneCard.id))
        .where(
          and(
            eq(devices.merchantId, cards.merchantId),
            eq(devices.status, 'active'),
            gt(devices.lastHeartbeatAt, onlineSince),
            or(
              eq(devices.cardId, cards.id),
              and(eq(phoneCard.bankCode, cards.bankCode), isNotNull(cards.accountNumber)),
              and(ne(phoneCard.bankCode, cards.bankCode), phoneHearsBank),
            ),
          ),
        ),
    );
  }

  /**
   * Cards that can take a new order, in a fixed order. Cards no online phone watches are left out
   * while there is a watched one, because a payment to an unwatched card is never seen.
   */
  async findPayableCards(merchantId: string) {
    const rows = await this.drizzle.db
      .select({ card: cards, watched: sql<boolean>`${this.isWatchedByOnlinePhone()}` })
      .from(cards)
      .where(this.isUsableBy(merchantId))
      .orderBy(asc(cards.createdAt), asc(cards.id));
    const watched = rows.filter((row) => row.watched);
    return (watched.length > 0 ? watched : rows).map((row) => row.card);
  }

  async findByMerchantRef(merchantId: string, merchantOrderRef: string) {
    const rows = await this.drizzle.db
      .select()
      .from(orders)
      .where(and(eq(orders.merchantId, merchantId), eq(orders.merchantOrderRef, merchantOrderRef)))
      .limit(1);
    return rows[0] ?? null;
  }

  async tryInsertReservation(params: {
    merchantId: string;
    cardId: string;
    merchantOrderRef: string;
    baseAmountRial: bigint;
    code: number;
    totalAmountRial: bigint;
    feeRial?: bigint;
    netRial?: bigint;
    reservedAt: Date;
    expiresAt: Date;
    cooldownUntil: Date;
    metadata: Record<string, unknown>;
    reuseWindowMs: number;
  }) {
    const inserted = await this.drizzle.db.execute<{ id: string }>(sql`
      INSERT INTO ${orders} (
        merchant_id, card_id, merchant_order_ref, base_amount_rial, code, total_amount_rial,
        fee_rial, net_rial, status, reserved_at, expires_at, cooldown_until, metadata
      )
      SELECT
        ${params.merchantId}::uuid, ${params.cardId}::uuid, ${params.merchantOrderRef},
        ${params.baseAmountRial.toString()}::bigint, ${params.code}::integer,
        ${params.totalAmountRial.toString()}::bigint,
        ${(params.feeRial ?? 0n).toString()}::bigint,
        ${(params.netRial ?? params.totalAmountRial).toString()}::bigint,
        'pending', ${params.reservedAt.toISOString()}::timestamptz,
        ${params.expiresAt.toISOString()}::timestamptz,
        ${params.cooldownUntil.toISOString()}::timestamptz,
        ${JSON.stringify(params.metadata)}::jsonb
      WHERE NOT EXISTS (
        SELECT 1 FROM ${orders}
        WHERE ${heldTotalCondition(params)}
          AND ${orders.totalAmountRial} = ${params.totalAmountRial.toString()}::bigint
      )
      ON CONFLICT (card_id, total_amount_rial) WHERE status IN ('pending', 'cooling')
      DO NOTHING
      RETURNING id
    `);

    const id = inserted.rows[0]?.id;
    if (!id) return null;
    const rows = await this.drizzle.db.select().from(orders).where(eq(orders.id, id)).limit(1);
    return rows[0] ?? null;
  }

  async findHeldTotals(params: {
    cardId: string;
    minTotalRial: bigint;
    maxTotalRial: bigint;
    reuseWindowMs: number;
  }): Promise<Set<bigint>> {
    const rows = await this.drizzle.db
      .select({ total: orders.totalAmountRial })
      .from(orders)
      .where(
        and(
          heldTotalCondition(params),
          gte(orders.totalAmountRial, params.minTotalRial),
          lte(orders.totalAmountRial, params.maxTotalRial),
        ),
      );
    return new Set(rows.map((row) => row.total));
  }

  async findByIdScoped(orderId: string, allowedMerchantIds: string[]) {
    if (allowedMerchantIds.length === 0) return null;
    const rows = await this.drizzle.db
      .select({
        order: orders,
        cardMasked: cards.cardNumberMasked,
        bankCode: cards.bankCode,
        sheba: cards.sheba,
        ownerName: cards.ownerName,
      })
      .from(orders)
      .innerJoin(cards, eq(orders.cardId, cards.id))
      .where(and(eq(orders.id, orderId), inArray(orders.merchantId, allowedMerchantIds)))
      .limit(1);
    return rows[0] ?? null;
  }

  async findTimelineArtifacts(orderId: string, merchantId: string) {
    const [inbounds, deliveries] = await Promise.all([
      this.drizzle.db
        .select()
        .from(inboundMessages)
        .where(
          and(
            eq(inboundMessages.merchantId, merchantId),
            eq(inboundMessages.matchedOrderId, orderId),
          ),
        )
        .orderBy(asc(inboundMessages.receivedAt)),
      this.drizzle.db
        .select()
        .from(webhookDeliveries)
        .where(
          and(
            eq(webhookDeliveries.merchantId, merchantId),
            eq(webhookDeliveries.orderId, orderId),
          ),
        )
        .orderBy(asc(webhookDeliveries.createdAt)),
    ]);
    return { inbounds, deliveries };
  }

  async cancelIfPending(orderId: string, merchantId: string) {
    const updated = await this.drizzle.db
      .update(orders)
      .set({ status: 'cancelled', updatedAt: new Date() })
      .where(
        and(
          eq(orders.id, orderId),
          eq(orders.merchantId, merchantId),
          eq(orders.status, 'pending'),
        ),
      )
      .returning();
    return updated[0] ?? null;
  }

  private buildAmountAndDateFilters(params: {
    amountRial?: number;
    minAmountRial?: number;
    maxAmountRial?: number;
    search?: string;
    from?: Date;
    to?: Date;
  }): SQL[] {
    const searchCond = params.search
      ? or(
          ilike(orders.merchantOrderRef, `%${params.search}%`),
          sql`CAST(${orders.id} AS TEXT) ILIKE ${`%${params.search}%`}`,
        )
      : undefined;

    return [
      params.amountRial !== undefined ? eq(orders.totalAmountRial, BigInt(params.amountRial)) : undefined,
      params.minAmountRial !== undefined ? gte(orders.totalAmountRial, BigInt(params.minAmountRial)) : undefined,
      params.maxAmountRial !== undefined ? lte(orders.totalAmountRial, BigInt(params.maxAmountRial)) : undefined,
      params.from ? gte(orders.reservedAt, params.from) : undefined,
      params.to ? lte(orders.reservedAt, params.to) : undefined,
      searchCond,
    ].filter((c): c is SQL => Boolean(c));
  }

  private buildOrdersWhere(params: {
    allowedMerchantIds: string[];
    merchantId?: string;
    status?: OrderStatus;
    cardId?: string;
    amountRial?: number;
    minAmountRial?: number;
    maxAmountRial?: number;
    search?: string;
    from?: Date;
    to?: Date;
  }): SQL | null {
    const scope = params.merchantId
      ? eq(orders.merchantId, params.merchantId)
      : params.allowedMerchantIds.length > 0
        ? inArray(orders.merchantId, params.allowedMerchantIds)
        : null;
    if (!scope) return null;

    const conditions: SQL[] = [scope, ...this.buildAmountAndDateFilters(params)];
    if (params.status) conditions.push(eq(orders.status, params.status));
    if (params.cardId) conditions.push(eq(orders.cardId, params.cardId));

    return combineConditions(conditions) ?? sql`TRUE`;
  }

  async findPaginated(params: {
    allowedMerchantIds: string[];
    merchantId?: string;
    status?: OrderStatus;
    cardId?: string;
    amountRial?: number;
    minAmountRial?: number;
    maxAmountRial?: number;
    search?: string;
    from?: Date;
    to?: Date;
    page: number;
    limit: number;
    exportAll?: boolean;
  }) {
    const whereClause = this.buildOrdersWhere(params);
    if (!whereClause) {
      return { items: [], total: 0 };
    }

    const baseSelect = () =>
      this.drizzle.db
        .select({ order: orders, cardMasked: cards.cardNumberMasked, bankCode: cards.bankCode })
        .from(orders)
        .innerJoin(cards, eq(orders.cardId, cards.id))
        .where(whereClause)
        .orderBy(desc(orders.reservedAt));

    return executePaginatedQuery({
      page: params.page,
      limit: params.limit,
      exportAll: params.exportAll,
      runTotal: () => this.drizzle.db.select({ count: count() }).from(orders).where(whereClause),
      runRows: (offset, limit) => baseSelect().limit(limit).offset(offset),
    });
  }

  async getSummary(allowedMerchantIds: string[], merchantId?: string) {
    const scopeIds = merchantId ? [merchantId] : allowedMerchantIds;
    if (scopeIds.length === 0) {
      return createEmptyOrderSummary();
    }
    return fetchAndBuildOrderSummary(this.drizzle.db, scopeIds);
  }
}
