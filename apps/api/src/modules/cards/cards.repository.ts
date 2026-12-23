import { Injectable } from '@nestjs/common';
import { cards, cardShares, merchants } from '@resid/db';
import { and, count, desc, eq, inArray, isNull, ne, or, type SQL, sql } from 'drizzle-orm';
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
    const sharedWithMerchant = this.drizzle.db
      .select({ cardId: cardShares.cardId })
      .from(cardShares)
      .where(eq(cardShares.merchantId, params.merchantId));
    const conditions: Array<SQL | undefined> = [
      or(eq(cards.merchantId, params.merchantId), inArray(cards.id, sharedWithMerchant)),
      isNull(cards.deletedAt),
    ];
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

  /** The shops each card is shared with. */
  async findShares(cardIds: string[]) {
    if (cardIds.length === 0) return [];
    return this.drizzle.db
      .select({
        cardId: cardShares.cardId,
        merchantId: cardShares.merchantId,
        merchantName: merchants.name,
      })
      .from(cardShares)
      .innerJoin(merchants, eq(cardShares.merchantId, merchants.id))
      .where(and(inArray(cardShares.cardId, cardIds), isNull(merchants.deletedAt)));
  }

  /** Changes the card's shares among `editable` shops and leaves every other share alone. */
  async replaceShares(cardId: string, merchantIds: string[], editable: string[]) {
    await this.drizzle.db.transaction(async (tx) => {
      if (editable.length > 0) {
        await tx
          .delete(cardShares)
          .where(and(eq(cardShares.cardId, cardId), inArray(cardShares.merchantId, editable)));
      }
      if (merchantIds.length > 0) {
        await tx
          .insert(cardShares)
          .values(merchantIds.map((merchantId) => ({ cardId, merchantId })))
          .onConflictDoNothing();
      }
    });
  }

  /** Whether another shop has registered the same bank account as its own card. */
  async isAccountRegisteredElsewhere(params: {
    merchantId: string;
    bankCode: string;
    accountNumber: string;
  }): Promise<boolean> {
    const rows = await this.drizzle.db
      .select({ id: cards.id })
      .from(cards)
      .innerJoin(merchants, eq(cards.merchantId, merchants.id))
      .where(
        and(
          ne(cards.merchantId, params.merchantId),
          eq(cards.bankCode, params.bankCode),
          sql`ltrim(${cards.accountNumber}, '0') = ltrim(${params.accountNumber}, '0')`,
          isNull(cards.deletedAt),
          isNull(merchants.deletedAt),
        ),
      )
      .limit(1);
    return rows.length > 0;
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
