import { Injectable } from '@nestjs/common';
import { merchants, reportViewers } from '@resid/db';
import { and, desc, eq, gt, isNull, lt, or } from 'drizzle-orm';
import { DrizzleService } from '../../common/db/drizzle.service';

const LAST_SEEN_STEP_MS = 60_000;

@Injectable()
export class ReportViewersRepository {
  constructor(private readonly drizzle: DrizzleService) {}

  list(merchantId: string) {
    return this.drizzle.db
      .select()
      .from(reportViewers)
      .where(and(eq(reportViewers.merchantId, merchantId), isNull(reportViewers.revokedAt)))
      .orderBy(desc(reportViewers.createdAt));
  }

  async create(params: {
    merchantId: string;
    label: string;
    codeHash: string;
    codeExpiresAt: Date;
    createdBy: string;
  }) {
    const rows = await this.drizzle.db.insert(reportViewers).values(params).returning();
    return rows[0] ?? null;
  }

  async revoke(merchantId: string, id: string) {
    const now = new Date();
    const rows = await this.drizzle.db
      .update(reportViewers)
      .set({ revokedAt: now, codeHash: null, tokenHash: null, updatedAt: now })
      .where(
        and(
          eq(reportViewers.id, id),
          eq(reportViewers.merchantId, merchantId),
          isNull(reportViewers.revokedAt),
        ),
      )
      .returning();
    return rows[0] ?? null;
  }

  /** Swaps a live code for a token in one statement, so a code can never be used twice. */
  async exchangeCode(codeHash: string, tokenHash: string) {
    const now = new Date();
    const rows = await this.drizzle.db
      .update(reportViewers)
      .set({ codeHash: null, codeExpiresAt: null, tokenHash, lastSeenAt: now, updatedAt: now })
      .where(
        and(
          eq(reportViewers.codeHash, codeHash),
          gt(reportViewers.codeExpiresAt, now),
          isNull(reportViewers.revokedAt),
        ),
      )
      .returning();
    return rows[0] ?? null;
  }

  async findByToken(tokenHash: string) {
    const rows = await this.drizzle.db
      .select({ viewer: reportViewers, merchant: merchants })
      .from(reportViewers)
      .innerJoin(merchants, eq(reportViewers.merchantId, merchants.id))
      .where(
        and(
          eq(reportViewers.tokenHash, tokenHash),
          isNull(reportViewers.revokedAt),
          isNull(merchants.deletedAt),
        ),
      )
      .limit(1);
    return rows[0] ?? null;
  }

  async touch(id: string) {
    const now = new Date();
    await this.drizzle.db
      .update(reportViewers)
      .set({ lastSeenAt: now })
      .where(
        and(
          eq(reportViewers.id, id),
          or(
            isNull(reportViewers.lastSeenAt),
            lt(reportViewers.lastSeenAt, new Date(now.getTime() - LAST_SEEN_STEP_MS)),
          ),
        ),
      );
  }

  async findShopName(merchantId: string) {
    const rows = await this.drizzle.db
      .select({ name: merchants.name })
      .from(merchants)
      .where(eq(merchants.id, merchantId))
      .limit(1);
    return rows[0]?.name ?? '';
  }
}
