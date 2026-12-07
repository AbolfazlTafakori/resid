import { Injectable } from '@nestjs/common';
import {
  cards,
  devices,
  events,
  merchantBrands,
  merchants,
  orders,
  paymentLinks,
  type ResidDatabase,
  webhookDeliveries,
} from '@resid/db';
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
  type SQL,
} from 'drizzle-orm';
import { DrizzleService } from '../../common/db/drizzle.service';
import { combineConditions, executePaginatedQuery } from '../../common/db/pagination.util';

export type PaymentLinksTx = Parameters<Parameters<ResidDatabase['transaction']>[0]>[0];

@Injectable()
export class PaymentLinksRepository {
  constructor(private readonly drizzle: DrizzleService) {}

  async runInTransaction<T>(fn: (tx: PaymentLinksTx) => Promise<T>): Promise<T> {
    return this.drizzle.db.transaction(fn);
  }

  async findByOrderId(orderId: string) {
    const rows = await this.drizzle.db
      .select()
      .from(paymentLinks)
      .where(eq(paymentLinks.orderId, orderId))
      .limit(1);
    return rows[0] ?? null;
  }

  async findPublicJoinByPublicId(publicId: string) {
    const rows = await this.drizzle.db
      .select({
        link: paymentLinks,
        merchantName: merchants.name,
        merchantSettings: merchants.settings,
        merchantWebhookSecret: merchants.webhookSecret,
        brand: merchantBrands,
        cardMasked: cards.cardNumberMasked,
        cardEncrypted: cards.cardNumberEncrypted,
        bankCode: cards.bankCode,
        ownerName: cards.ownerName,
      })
      .from(paymentLinks)
      .innerJoin(merchants, eq(paymentLinks.merchantId, merchants.id))
      .innerJoin(cards, eq(paymentLinks.cardId, cards.id))
      .leftJoin(merchantBrands, eq(merchants.id, merchantBrands.merchantId))
      .where(eq(paymentLinks.publicId, publicId))
      .limit(1);
    return rows[0] ?? null;
  }

  async findByPublicIdScoped(publicId: string, allowedMerchantIds: string[]) {
    if (allowedMerchantIds.length === 0) return null;
    const rows = await this.drizzle.db
      .select({
        link: paymentLinks,
        merchantName: merchants.name,
        cardMasked: cards.cardNumberMasked,
        bankCode: cards.bankCode,
        orderStatus: orders.status,
      })
      .from(paymentLinks)
      .innerJoin(merchants, eq(paymentLinks.merchantId, merchants.id))
      .innerJoin(cards, eq(paymentLinks.cardId, cards.id))
      .innerJoin(orders, eq(paymentLinks.orderId, orders.id))
      .where(
        and(
          eq(paymentLinks.publicId, publicId),
          inArray(paymentLinks.merchantId, allowedMerchantIds),
        ),
      )
      .limit(1);
    return rows[0] ?? null;
  }

  async insertPaymentLinkInTx(
    tx: PaymentLinksTx,
    values: typeof paymentLinks.$inferInsert,
  ) {
    const inserted = await tx.insert(paymentLinks).values(values).returning();
    return inserted[0] ?? null;
  }

  async markViewedOnceInTx(tx: PaymentLinksTx, publicId: string, now: Date) {
    const updated = await tx
      .update(paymentLinks)
      .set({ viewedAt: now, updatedAt: now })
      .where(and(eq(paymentLinks.publicId, publicId), isNull(paymentLinks.viewedAt)))
      .returning();
    return updated[0] ?? null;
  }

  async markCancelledInTx(
    tx: PaymentLinksTx,
    publicId: string,
    merchantId: string,
    now: Date,
  ) {
    const updated = await tx
      .update(paymentLinks)
      .set({ status: 'cancelled', cancelledAt: now, updatedAt: now })
      .where(
        and(
          eq(paymentLinks.publicId, publicId),
          eq(paymentLinks.merchantId, merchantId),
          eq(paymentLinks.status, 'pending'),
        ),
      )
      .returning();
    return updated[0] ?? null;
  }

  async findPaginated(params: {
    allowedMerchantIds: string[];
    merchantId?: string;
    status?: 'pending' | 'paid' | 'expired' | 'cancelled';
    search?: string;
    from?: Date;
    to?: Date;
    page: number;
    limit: number;
    exportAll?: boolean;
  }) {
    const conditions: SQL[] = [];
    if (params.merchantId) {
      conditions.push(eq(paymentLinks.merchantId, params.merchantId));
    } else if (params.allowedMerchantIds.length > 0) {
      conditions.push(inArray(paymentLinks.merchantId, params.allowedMerchantIds));
    } else {
      return { items: [], total: 0 };
    }
    if (params.status) conditions.push(eq(paymentLinks.status, params.status));
    if (params.from) conditions.push(gte(paymentLinks.createdAt, params.from));
    if (params.to) conditions.push(lte(paymentLinks.createdAt, params.to));
    if (params.search?.trim()) {
      const pattern = `%${params.search.trim()}%`;
      const searchCond = or(
        ilike(paymentLinks.publicId, pattern),
        ilike(paymentLinks.orderRef, pattern),
        ilike(paymentLinks.customerRef, pattern),
      );
      if (searchCond) conditions.push(searchCond);
    }

    const whereClause = combineConditions(conditions);
    return executePaginatedQuery({
      page: params.page,
      limit: params.limit,
      ...(params.exportAll !== undefined ? { exportAll: params.exportAll } : {}),
      runTotal: () =>
        this.drizzle.db.select({ count: count() }).from(paymentLinks).where(whereClause),
      runRows: (offset, limit) =>
        this.drizzle.db
          .select({
            link: paymentLinks,
            merchantName: merchants.name,
            bankCode: cards.bankCode,
            cardMasked: cards.cardNumberMasked,
          })
          .from(paymentLinks)
          .innerJoin(merchants, eq(paymentLinks.merchantId, merchants.id))
          .innerJoin(cards, eq(paymentLinks.cardId, cards.id))
          .where(whereClause)
          .orderBy(desc(paymentLinks.createdAt))
          .limit(limit)
          .offset(offset),
    });
  }

  async findDetailArtifacts(publicId: string, orderId: string, merchantId: string) {
    const [linkEvents, deliveries] = await Promise.all([
      this.drizzle.db
        .select()
        .from(events)
        .where(and(eq(events.merchantId, merchantId), eq(events.paymentLinkId, publicId)))
        .orderBy(desc(events.createdAt)),
      this.drizzle.db
        .select()
        .from(webhookDeliveries)
        .where(and(eq(webhookDeliveries.merchantId, merchantId), eq(webhookDeliveries.orderId, orderId)))
        .orderBy(desc(webhookDeliveries.createdAt)),
    ]);
    return { events: linkEvents, deliveries };
  }

  async findOrderCardRow(orderId: string) {
    const rows = await this.drizzle.db
      .select({ order: orders, card: cards })
      .from(orders)
      .innerJoin(cards, eq(orders.cardId, cards.id))
      .where(eq(orders.id, orderId))
      .limit(1);
    return rows[0] ?? null;
  }

  async findActiveDeviceForCard(merchantId: string, cardId: string) {
    const rows = await this.drizzle.db
      .select({ device: devices, card: cards, merchant: merchants })
      .from(devices)
      .innerJoin(cards, eq(devices.cardId, cards.id))
      .innerJoin(merchants, eq(devices.merchantId, merchants.id))
      .where(
        and(
          eq(devices.merchantId, merchantId),
          eq(devices.status, 'active'),
          eq(devices.cardId, cardId),
        ),
      )
      .limit(1);
    if (rows[0]) return rows[0];

    const fallbackRows = await this.drizzle.db
      .select({ device: devices, card: cards, merchant: merchants })
      .from(devices)
      .innerJoin(cards, eq(devices.cardId, cards.id))
      .innerJoin(merchants, eq(devices.merchantId, merchants.id))
      .where(and(eq(devices.merchantId, merchantId), eq(devices.status, 'active')))
      .limit(1);
    return fallbackRows[0] ?? null;
  }
}
