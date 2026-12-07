import { Injectable } from '@nestjs/common';
import { merchants, orders, plans } from '@resid/db';
import { and, asc, count, eq, gte, isNull, lte, sql, type SQL } from 'drizzle-orm';
import { DrizzleService } from '../../common/db/drizzle.service';

@Injectable()
export class PlansRepository {
  constructor(private readonly drizzle: DrizzleService) {}

  async listPlansWithMerchantCounts() {
    const [planRows, merchantCountRows] = await Promise.all([
      this.drizzle.db.select().from(plans).orderBy(asc(plans.minAmountRial), asc(plans.feePercent)),
      this.drizzle.db
        .select({
          planId: merchants.planId,
          total: count(),
        })
        .from(merchants)
        .where(isNull(merchants.deletedAt))
        .groupBy(merchants.planId),
    ]);
    const countsByPlanId = new Map<string, number>();
    for (const row of merchantCountRows) {
      if (row.planId) {
        countsByPlanId.set(row.planId, row.total);
      }
    }
    return planRows.map((p) => ({
      plan: p,
      merchantsCount: countsByPlanId.get(p.id) ?? 0,
    }));
  }

  async findPlanById(id: string) {
    const rows = await this.drizzle.db.select().from(plans).where(eq(plans.id, id)).limit(1);
    return rows[0] ?? null;
  }

  async findPlanByName(name: string) {
    const rows = await this.drizzle.db.select().from(plans).where(eq(plans.name, name)).limit(1);
    return rows[0] ?? null;
  }

  async createPlan(values: typeof plans.$inferInsert) {
    const inserted = await this.drizzle.db.insert(plans).values(values).returning();
    return inserted[0] ?? null;
  }

  async updatePlan(id: string, patch: Partial<typeof plans.$inferInsert>) {
    const updated = await this.drizzle.db
      .update(plans)
      .set({ ...patch, updatedAt: new Date() })
      .where(eq(plans.id, id))
      .returning();
    return updated[0] ?? null;
  }

  async findMerchantById(merchantId: string) {
    const rows = await this.drizzle.db
      .select()
      .from(merchants)
      .where(and(eq(merchants.id, merchantId), isNull(merchants.deletedAt)))
      .limit(1);
    return rows[0] ?? null;
  }

  async updateMerchantPlan(merchantId: string, planId: string | null) {
    const updated = await this.drizzle.db
      .update(merchants)
      .set({ planId, updatedAt: new Date() })
      .where(and(eq(merchants.id, merchantId), isNull(merchants.deletedAt)))
      .returning();
    return updated[0] ?? null;
  }

  async getMerchantWithPlan(merchantId: string) {
    const rows = await this.drizzle.db
      .select({
        merchantId: merchants.id,
        merchantName: merchants.name,
        plan: plans,
      })
      .from(merchants)
      .leftJoin(plans, eq(merchants.planId, plans.id))
      .where(and(eq(merchants.id, merchantId), isNull(merchants.deletedAt)))
      .limit(1);
    return rows[0] ?? null;
  }

  async aggregateSettlement(params: {
    merchantId?: string;
    from?: Date;
    to?: Date;
  }) {
    const orderConditions: SQL[] = [eq(orders.status, 'paid')];
    if (params.from) orderConditions.push(gte(orders.paidAt, params.from));
    if (params.to) orderConditions.push(lte(orders.paidAt, params.to));
    if (params.merchantId) orderConditions.push(eq(orders.merchantId, params.merchantId));

    const reviewConditions: SQL[] = [eq(orders.status, 'paid_review')];
    if (params.from) reviewConditions.push(gte(orders.paidAt, params.from));
    if (params.to) reviewConditions.push(lte(orders.paidAt, params.to));
    if (params.merchantId) reviewConditions.push(eq(orders.merchantId, params.merchantId));

    const merchantFilter: SQL[] = [isNull(merchants.deletedAt)];
    if (params.merchantId) merchantFilter.push(eq(merchants.id, params.merchantId));

    const [merchantRows, paidAgg, reviewAgg] = await Promise.all([
      this.drizzle.db
        .select({
          merchantId: merchants.id,
          merchantName: merchants.name,
          merchantSlug: merchants.slug,
          planName: plans.name,
          planDisplayNameFa: plans.displayNameFa,
          feePercent: plans.feePercent,
        })
        .from(merchants)
        .leftJoin(plans, eq(merchants.planId, plans.id))
        .where(and(...merchantFilter))
        .orderBy(asc(merchants.name)),
      this.drizzle.db
        .select({
          merchantId: orders.merchantId,
          paidCount: count(),
          grossRial: sql<string>`COALESCE(SUM(${orders.totalAmountRial}), 0)::text`,
          feeRial: sql<string>`COALESCE(SUM(${orders.feeRial}), 0)::text`,
          netRial: sql<string>`COALESCE(SUM(${orders.netRial}), 0)::text`,
        })
        .from(orders)
        .where(and(...orderConditions))
        .groupBy(orders.merchantId),
      this.drizzle.db
        .select({
          merchantId: orders.merchantId,
          reviewCount: count(),
          reviewRial: sql<string>`COALESCE(SUM(${orders.totalAmountRial}), 0)::text`,
        })
        .from(orders)
        .where(and(...reviewConditions))
        .groupBy(orders.merchantId),
    ]);

    return { merchantRows, paidAgg, reviewAgg };
  }
}
