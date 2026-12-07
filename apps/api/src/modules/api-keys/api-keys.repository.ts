import { Injectable } from '@nestjs/common';
import { apiKeys } from '@resid/db';
import { and, desc, eq } from 'drizzle-orm';
import { DrizzleService } from '../../common/db/drizzle.service';

@Injectable()
export class ApiKeysRepository {
  constructor(private readonly drizzle: DrizzleService) {}

  async listByMerchant(merchantId: string) {
    return this.drizzle.db
      .select()
      .from(apiKeys)
      .where(eq(apiKeys.merchantId, merchantId))
      .orderBy(desc(apiKeys.createdAt));
  }

  async findById(merchantId: string, id: string) {
    const rows = await this.drizzle.db
      .select()
      .from(apiKeys)
      .where(and(eq(apiKeys.merchantId, merchantId), eq(apiKeys.id, id)))
      .limit(1);
    return rows[0] ?? null;
  }

  async create(params: {
    merchantId: string;
    keyId: string;
    keySecretHash: string;
    scopes: string[];
    expiresAt: Date | null;
  }) {
    const inserted = await this.drizzle.db
      .insert(apiKeys)
      .values({
        merchantId: params.merchantId,
        keyId: params.keyId,
        keySecretHash: params.keySecretHash,
        scopes: params.scopes,
        expiresAt: params.expiresAt,
      })
      .returning();
    return inserted[0] ?? null;
  }

  async revoke(merchantId: string, id: string, now: Date) {
    const updated = await this.drizzle.db
      .update(apiKeys)
      .set({ revokedAt: now, updatedAt: now })
      .where(and(eq(apiKeys.merchantId, merchantId), eq(apiKeys.id, id)))
      .returning();
    return updated[0] ?? null;
  }
}
