import { Injectable } from '@nestjs/common';
import { cards, inboundMessages, merchants, orders, plans, webhookDeliveries } from '@resid/db';
import type { OrderStatus } from '@resid/shared';
import {
  and,
  asc,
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
import { combineConditions, executePaginatedQuery } from '../../common/db/pagination.util';
import { createEmptyOrderSummary, fetchAndBuildOrderSummary } from './orders-summary.helper';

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

  async findActiveCard(merchantId: string, cardId?: string) {
    const conditions: SQL[] = [
      eq(cards.merchantId, merchantId),
      eq(cards.status, 'active'),
      isNull(cards.deletedAt),
    ];
    if (cardId) {
      conditions.push(eq(cards.id, cardId));
    }
    const rows = await this.drizzle.db
      .select()
      .from(cards)
      .where(and(...conditions))
      .orderBy(asc(cards.createdAt))
      .limit(1);
    return rows[0] ?? null;
  }

  /**
   * Auto-selects the active card currently carrying the fewest open (pending/cooling) orders, so
   * high-volume traffic is spread across a merchant's cards. This both balances load and preserves
   * the most free unique-amount slots per card. Ties are broken randomly to avoid herd selection.
   */
  async findLeastLoadedActiveCard(merchantId: string) {
    const openCount = sql<number>`COUNT(${orders.id}) FILTER (WHERE ${orders.status} IN ('pending', 'cooling'))`;
    const rows = await this.drizzle.db
      .select({ card: cards, openCount })
      .from(cards)
      .leftJoin(orders, eq(orders.cardId, cards.id))
      .where(
        and(eq(cards.merchantId, merchantId), eq(cards.status, 'active'), isNull(cards.deletedAt)),
      )
      .groupBy(cards.id)
      .orderBy(asc(openCount), sql`random()`)
      .limit(1);
    return rows[0]?.card ?? null;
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
  }) {
    const inserted = await this.drizzle.db
      .insert(orders)
      .values({
        merchantId: params.merchantId,
        cardId: params.cardId,
        merchantOrderRef: params.merchantOrderRef,
        baseAmountRial: params.baseAmountRial,
        code: params.code,
        totalAmountRial: params.totalAmountRial,
        feeRial: params.feeRial ?? 0n,
        netRial: params.netRial ?? params.totalAmountRial,
        status: 'pending',
        reservedAt: params.reservedAt,
        expiresAt: params.expiresAt,
        cooldownUntil: params.cooldownUntil,
        metadata: params.metadata,
      })
      .onConflictDoNothing({
        target: [orders.merchantId, orders.cardId, orders.totalAmountRial],
        where: sql`status IN ('pending', 'cooling')`,
      })
      .returning();

    return inserted[0] ?? null;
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
