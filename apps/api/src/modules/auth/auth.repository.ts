import { Injectable } from '@nestjs/common';
import { merchants, merchantUsers, users } from '@resid/db';
import { and, eq, isNull } from 'drizzle-orm';
import { DrizzleService } from '../../common/db/drizzle.service';

@Injectable()
export class AuthRepository {
  constructor(private readonly drizzle: DrizzleService) {}

  async findUserByEmail(email: string) {
    const rows = await this.drizzle.db
      .select()
      .from(users)
      .where(eq(users.email, email.toLowerCase()))
      .limit(1);
    return rows[0] ?? null;
  }

  async findUserById(userId: string) {
    const rows = await this.drizzle.db.select().from(users).where(eq(users.id, userId)).limit(1);
    return rows[0] ?? null;
  }

  async findMembershipsByUserId(userId: string) {
    return this.drizzle.db
      .select({
        merchantId: merchantUsers.merchantId,
        role: merchantUsers.role,
        merchantName: merchants.name,
        merchantSlug: merchants.slug,
        merchantStatus: merchants.status,
      })
      .from(merchantUsers)
      .innerJoin(merchants, eq(merchantUsers.merchantId, merchants.id))
      .where(and(eq(merchantUsers.userId, userId), isNull(merchants.deletedAt)));
  }

  async setTotpSecret(userId: string, sealedSecret: string | null) {
    await this.drizzle.db
      .update(users)
      .set({ totpSecret: sealedSecret, updatedAt: new Date() })
      .where(eq(users.id, userId));
  }

  async updatePasswordAndClearMustChange(userId: string, passwordHash: string) {
    await this.drizzle.db
      .update(users)
      .set({
        passwordHash,
        mustChangePassword: false,
        updatedAt: new Date(),
      })
      .where(eq(users.id, userId));
  }
}
