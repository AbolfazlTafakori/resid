import { Injectable } from '@nestjs/common';
import { cards } from '@resid/db';
import { and, count, desc, eq, isNull, type SQL } from 'drizzle-orm';
import { DrizzleService } from '../../common/db/drizzle.service';

@Injectable()
export class CardsRepository {
  constructor(private readonly drizzle: DrizzleService) {}

  async findPaginated(params: {
    merchantId: string;
    status?: 'active' | 'inactive';
    page: number;
    limit: number;
    exportAll?: boolean;
  }) {
    const conditions: SQL[] = [eq(cards.merchantId, params.merchantId), isNull(cards.deletedAt)];
    if (params.status) {
      conditions.push(eq(cards.status, params.status));
    }
    const whereClause = and(...conditions);

    const totalRows = await this.drizzle.db
      .select({ total: count() })
      .from(cards)
      .where(whereClause);
    const total = totalRows[0]?.total ?? 0;

    const query = this.drizzle.db
      .select()
      .from(cards)
      .where(whereClause)
      .orderBy(desc(cards.createdAt));

    const items = params.exportAll
      ? await query.limit(5000)
      : await query.limit(params.limit).offset((params.page - 1) * params.limit);

    return { items, total };
  }

  async findById(merchantId: string, id: string) {
    const rows = await this.drizzle.db
      .select()
      .from(cards)
      .where(and(eq(cards.id, id), eq(cards.merchantId, merchantId), isNull(cards.deletedAt)))
      .limit(1);
    return rows[0] ?? null;
  }

  async create(params: {
    merchantId: string;
    bankCode: string;
    cardNumberMasked: string;
    cardNumberEncrypted?: string | null;
    sheba: string;
    accountNumber?: string | null;
    ownerName: string;
    status: 'active' | 'inactive';
  }) {
    const inserted = await this.drizzle.db.insert(cards).values(params).returning();
    return inserted[0] ?? null;
  }

  async update(
    merchantId: string,
    id: string,
    patch: Partial<{
      bankCode: string;
      cardNumberMasked: string;
      cardNumberEncrypted: string | null;
      sheba: string;
      accountNumber: string | null;
      ownerName: string;
      status: 'active' | 'inactive';
    }>,
  ) {
    const updated = await this.drizzle.db
      .update(cards)
      .set({ ...patch, updatedAt: new Date() })
      .where(and(eq(cards.id, id), eq(cards.merchantId, merchantId), isNull(cards.deletedAt)))
      .returning();
    return updated[0] ?? null;
  }

  async softDelete(merchantId: string, id: string) {
    const now = new Date();
    const updated = await this.drizzle.db
      .update(cards)
      .set({ deletedAt: now, status: 'inactive', updatedAt: now })
      .where(and(eq(cards.id, id), eq(cards.merchantId, merchantId), isNull(cards.deletedAt)))
      .returning();
    return updated[0] ?? null;
  }
}
