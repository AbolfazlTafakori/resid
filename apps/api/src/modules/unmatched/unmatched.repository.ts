import { Injectable } from '@nestjs/common';
import {
  cards,
  inboundMessages,
  merchants,
  orders,
  type ResidDatabase,
  webhookDeliveries,
} from '@resid/db';
import { and, count, desc, eq, gte, inArray, notInArray, or, sql, type SQL } from 'drizzle-orm';
import { DrizzleService } from '../../common/db/drizzle.service';
import { executePaginatedQuery } from '../../common/db/pagination.util';

export type UnmatchedTx = Parameters<Parameters<ResidDatabase['transaction']>[0]>[0];

@Injectable()
export class UnmatchedRepository {
  constructor(private readonly drizzle: DrizzleService) {}

  async runInTransaction<T>(fn: (tx: UnmatchedTx) => Promise<T>): Promise<T> {
    return this.drizzle.db.transaction(fn);
  }

  async findPaginated(params: {
    allowedMerchantIds: string[];
    merchantId?: string;
    includeInvalid: boolean;
    page: number;
    limit: number;
    exportAll?: boolean;
  }) {
    const conditions: SQL[] = [
      params.includeInvalid
        ? inArray(inboundMessages.matchStatus, ['unmatched', 'invalid'])
        : eq(inboundMessages.matchStatus, 'unmatched'),
    ];

    if (params.merchantId) {
      conditions.push(eq(inboundMessages.merchantId, params.merchantId));
    } else if (params.allowedMerchantIds.length > 0) {
      conditions.push(inArray(inboundMessages.merchantId, params.allowedMerchantIds));
    } else {
      return { items: [], total: 0 };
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

  async lockInbound(tx: UnmatchedTx, inboundId: string) {
    const rows = await tx
      .select()
      .from(inboundMessages)
      .where(eq(inboundMessages.id, inboundId))
      .for('update')
      .limit(1);
    return rows[0] ?? null;
  }

  /** The order may belong to another shop that shares one of the merchant's cards. */
  async lockOrderOnCardOf(tx: UnmatchedTx, orderId: string, merchantId: string) {
    const rows = await tx
      .select({ order: orders })
      .from(orders)
      .innerJoin(cards, eq(orders.cardId, cards.id))
      .where(and(eq(orders.id, orderId), eq(cards.merchantId, merchantId)))
      .for('update', { of: orders })
      .limit(1);
    return rows[0]?.order ?? null;
  }

  async markConfirmed(
    tx: UnmatchedTx,
    params: { inboundId: string; orderId: string; merchantId: string; paidAt: Date },
  ): Promise<boolean> {
    const updatedOrders = await tx
      .update(orders)
      .set({
        status: 'paid',
        paidAt: params.paidAt,
        matchedInboundId: params.inboundId,
        updatedAt: params.paidAt,
      })
      .where(
        and(
          eq(orders.id, params.orderId),
          eq(orders.merchantId, params.merchantId),
          inArray(orders.status, ['pending', 'cooling', 'expired']),
        ),
      )
      .returning({ id: orders.id });

    if (updatedOrders.length === 0) {
      return false;
    }

    await tx
      .update(inboundMessages)
      .set({
        matchStatus: 'matched',
        matchedOrderId: params.orderId,
        merchantId: params.merchantId,
        failureReason: null,
        updatedAt: params.paidAt,
      })
      .where(eq(inboundMessages.id, params.inboundId));

    return true;
  }

  async findMerchantWebhookUrl(tx: UnmatchedTx, merchantId: string) {
    const rows = await tx
      .select({ webhookUrl: merchants.webhookUrl })
      .from(merchants)
      .where(eq(merchants.id, merchantId))
      .limit(1);
    return rows[0]?.webhookUrl ?? null;
  }

  async insertWebhookDelivery(
    tx: UnmatchedTx,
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

  async findById(inboundId: string) {
    const rows = await this.drizzle.db
      .select()
      .from(inboundMessages)
      .where(eq(inboundMessages.id, inboundId))
      .limit(1);
    return rows[0] ?? null;
  }

  /** Orders an unmatched amount could belong to: open ones, recently closed ones, and rounded pays. */
  async findCandidateOrders(params: {
    /** Shops whose cards received the money. */
    cardOwnerIds: string[];
    /** Shops the reader may see. */
    allowedMerchantIds: string[];
    amounts: bigint[];
    closedSince: Date;
  }) {
    const { cardOwnerIds, allowedMerchantIds, amounts, closedSince } = params;
    if (cardOwnerIds.length === 0 || allowedMerchantIds.length === 0 || amounts.length === 0) {
      return [];
    }
    return this.drizzle.db
      .select({
        id: orders.id,
        merchantId: orders.merchantId,
        merchantName: merchants.name,
        cardOwnerId: cards.merchantId,
        cardId: orders.cardId,
        merchantOrderRef: orders.merchantOrderRef,
        status: orders.status,
        baseAmountRial: orders.baseAmountRial,
        totalAmountRial: orders.totalAmountRial,
        reservedAt: orders.reservedAt,
        expiresAt: orders.expiresAt,
        paidAt: orders.paidAt,
        updatedAt: orders.updatedAt,
      })
      .from(orders)
      .innerJoin(cards, eq(orders.cardId, cards.id))
      .innerJoin(merchants, eq(orders.merchantId, merchants.id))
      .where(
        and(
          inArray(cards.merchantId, cardOwnerIds),
          inArray(orders.merchantId, allowedMerchantIds),
          or(
            and(eq(orders.status, 'pending'), inArray(orders.totalAmountRial, amounts)),
            and(eq(orders.status, 'pending'), inArray(orders.baseAmountRial, amounts)),
            and(
              inArray(orders.status, ['cooling', 'expired', 'cancelled']),
              inArray(orders.totalAmountRial, amounts),
              gte(orders.updatedAt, closedSince),
            ),
          ),
        ),
      );
  }

  /**
   * Returns null when the message is already tied to an order and must stay that way.
   * The operator's note never replaces a system reason, e.g. the spoofed-sender warning.
   */
  async markIgnored(inboundId: string, reason?: string) {
    const trimmedReason = reason?.trim();
    const updated = await this.drizzle.db
      .update(inboundMessages)
      .set({
        matchStatus: 'ignored',
        ...(trimmedReason ? { failureReason: sql`coalesce(${inboundMessages.failureReason}, ${trimmedReason})` } : {}),
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(inboundMessages.id, inboundId),
          notInArray(inboundMessages.matchStatus, ['matched', 'reversed']),
        ),
      )
      .returning();
    return updated[0] ?? null;
  }
}
