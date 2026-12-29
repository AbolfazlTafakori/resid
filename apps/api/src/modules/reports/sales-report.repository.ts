import { Injectable } from '@nestjs/common';
import { cards, merchants, orders } from '@resid/db';
import { and, asc, count, desc, eq, gte, inArray, isNull, lte, max, sql } from 'drizzle-orm';
import { DrizzleService } from '../../common/db/drizzle.service';

interface Range {
  from: Date;
  to: Date;
}

const totalRial = sql<string>`COALESCE(SUM(${orders.totalAmountRial}), 0)::text`;

@Injectable()
export class SalesReportRepository {
  constructor(private readonly drizzle: DrizzleService) {}

  private settledIn(merchantIds: string[], status: 'paid' | 'reversed', { from, to }: Range) {
    return and(
      inArray(orders.merchantId, merchantIds),
      eq(orders.status, status),
      gte(orders.paidAt, from),
      lte(orders.paidAt, to),
    );
  }

  findShops(merchantIds: string[]) {
    return this.drizzle.db
      .select({ id: merchants.id, name: merchants.name })
      .from(merchants)
      .where(and(inArray(merchants.id, merchantIds), isNull(merchants.deletedAt)))
      .orderBy(asc(merchants.createdAt));
  }

  salesByDay(merchantIds: string[], range: Range) {
    const day = sql<string>`to_char(${orders.paidAt} AT TIME ZONE 'Asia/Tehran', 'YYYY-MM-DD')`;
    return this.drizzle.db
      .select({
        merchantId: orders.merchantId,
        day,
        paidCount: count(),
        grossRial: totalRial,
        feeRial: sql<string>`COALESCE(SUM(${orders.feeRial}), 0)::text`,
      })
      .from(orders)
      .where(this.settledIn(merchantIds, 'paid', range))
      .groupBy(orders.merchantId, sql`2`);
  }

  salesByCard(merchantIds: string[], range: Range) {
    return this.drizzle.db
      .select({
        merchantId: orders.merchantId,
        cardMasked: cards.cardNumberMasked,
        bankCode: cards.bankCode,
        paidCount: count(),
        grossRial: totalRial,
      })
      .from(orders)
      .innerJoin(cards, eq(orders.cardId, cards.id))
      .where(this.settledIn(merchantIds, 'paid', range))
      .groupBy(orders.merchantId, cards.id)
      .orderBy(desc(sql`SUM(${orders.totalAmountRial})`));
  }

  totals(merchantIds: string[], status: 'paid' | 'reversed', range: Range) {
    return this.drizzle.db
      .select({ merchantId: orders.merchantId, orderCount: count(), grossRial: totalRial })
      .from(orders)
      .where(this.settledIn(merchantIds, status, range))
      .groupBy(orders.merchantId);
  }

  lastSales(merchantIds: string[]) {
    return this.drizzle.db
      .select({ merchantId: orders.merchantId, at: max(orders.paidAt) })
      .from(orders)
      .where(and(inArray(orders.merchantId, merchantIds), eq(orders.status, 'paid')))
      .groupBy(orders.merchantId);
  }

  recentSales(merchantId: string, range: Range, limit = 30) {
    return this.drizzle.db
      .select({
        orderRef: orders.merchantOrderRef,
        amountRial: orders.totalAmountRial,
        paidAt: orders.paidAt,
        bankCode: sql<string>`COALESCE(${cards.bankCode},'crypto')`,
        cardMasked: sql<string>`COALESCE(${cards.cardNumberMasked},'رمزارز')`,
      })
      .from(orders)
      .leftJoin(cards, eq(orders.cardId, cards.id))
      .where(this.settledIn([merchantId], 'paid', range))
      .orderBy(desc(orders.paidAt))
      .limit(limit);
  }
}
