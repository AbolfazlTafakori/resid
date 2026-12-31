import { Injectable } from '@nestjs/common';
import { merchantBrands, merchants, merchantUsers, plans } from '@resid/db';
import type { MerchantSettings } from '@resid/shared';
import { and, count, desc, eq, ilike, inArray, isNull, or, type SQL } from 'drizzle-orm';
import { DrizzleService } from '../../common/db/drizzle.service';

@Injectable()
export class MerchantsRepository {
  constructor(private readonly drizzle: DrizzleService) {}

  async findPaginated(params: {
    allowedMerchantIds: string[];
    singleTenantMerchantId?: string;
    status?: 'active' | 'suspended';
    search?: string;
    page: number;
    limit: number;
    exportAll?: boolean;
  }) {
    const conditions: SQL[] = [isNull(merchants.deletedAt)];

    if (params.singleTenantMerchantId) {
      conditions.push(eq(merchants.id, params.singleTenantMerchantId));
    } else if (params.allowedMerchantIds.length > 0) {
      conditions.push(inArray(merchants.id, params.allowedMerchantIds));
    } else {
      return { items: [], total: 0 };
    }

    if (params.status) {
      conditions.push(eq(merchants.status, params.status));
    }
    if (params.search) {
      const pattern = `%${params.search}%`;
      const searchCond = or(ilike(merchants.name, pattern), ilike(merchants.slug, pattern));
      if (searchCond) {
        conditions.push(searchCond);
      }
    }

    const whereClause = and(...conditions);
    const totalRows = await this.drizzle.db
      .select({ total: count() })
      .from(merchants)
      .where(whereClause);
    const total = totalRows[0]?.total ?? 0;

    const query = this.drizzle.db
      .select()
      .from(merchants)
      .where(whereClause)
      .orderBy(desc(merchants.createdAt));

    const items = params.exportAll
      ? await query.limit(5000)
      : await query.limit(params.limit).offset((params.page - 1) * params.limit);

    return { items, total };
  }

  async findById(merchantId: string) {
    const rows = await this.drizzle.db
      .select()
      .from(merchants)
      .where(and(eq(merchants.id, merchantId), isNull(merchants.deletedAt)))
      .limit(1);
    return rows[0] ?? null;
  }

  async findBySlug(slug: string) {
    const rows = await this.drizzle.db
      .select()
      .from(merchants)
      .where(eq(merchants.slug, slug))
      .limit(1);
    return rows[0] ?? null;
  }

  async createWithOwner(params: {
    name: string;
    slug: string;
    webhookUrl: string | null;
    sealedWebhookSecret: string;
    settings: MerchantSettings;
    ownerUserId: string;
  }) {
    return this.drizzle.db.transaction(async (tx) => {
      const starterPlans = await tx
        .select({ id: plans.id })
        .from(plans)
        .where(eq(plans.name, 'starter'))
        .limit(1);

      const inserted = await tx
        .insert(merchants)
        .values({
          name: params.name,
          slug: params.slug,
          status: 'active',
          planId: starterPlans[0]?.id ?? null,
          webhookUrl: params.webhookUrl,
          webhookSecret: params.sealedWebhookSecret,
          settings: params.settings,
        })
        .returning();

      const merchant = inserted[0];
      if (!merchant) {
        throw new Error('Failed to create merchant');
      }

      await tx.insert(merchantUsers).values({
        userId: params.ownerUserId,
        merchantId: merchant.id,
        role: 'owner',
      });

      await tx
        .insert(merchantBrands)
        .values({ merchantId: merchant.id })
        .onConflictDoNothing({ target: merchantBrands.merchantId });

      return merchant;
    });
  }

  async updateById(
    merchantId: string,
    patch: Partial<{
      name: string;
      status: 'active' | 'suspended';
      planId: string | null;
      webhookUrl: string | null;
      webhookSecret: string | null;
      settings: MerchantSettings;
    }>,
  ) {
    const updated = await this.drizzle.db
      .update(merchants)
      .set({
        ...patch,
        updatedAt: new Date(),
      })
      .where(and(eq(merchants.id, merchantId), isNull(merchants.deletedAt)))
      .returning();
    return updated[0] ?? null;
  }

  async softDeleteById(merchantId: string) {
    const deleted = await this.drizzle.db
      .update(merchants)
      .set({
        status: 'suspended',
        deletedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(and(eq(merchants.id, merchantId), isNull(merchants.deletedAt)))
      .returning();
    return deleted[0] ?? null;
  }
}
