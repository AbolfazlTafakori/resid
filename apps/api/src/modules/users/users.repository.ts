import { Injectable } from '@nestjs/common';
import { merchantUsers, users } from '@resid/db';
import type { MerchantRole } from '@resid/shared';
import { and, eq } from 'drizzle-orm';
import { DrizzleService } from '../../common/db/drizzle.service';

@Injectable()
export class UsersRepository {
  constructor(private readonly drizzle: DrizzleService) {}

  async listByMerchant(merchantId: string) {
    return this.drizzle.db
      .select({
        userId: users.id,
        email: users.email,
        status: users.status,
        totpSecret: users.totpSecret,
        role: merchantUsers.role,
        createdAt: merchantUsers.createdAt,
      })
      .from(merchantUsers)
      .innerJoin(users, eq(merchantUsers.userId, users.id))
      .where(eq(merchantUsers.merchantId, merchantId));
  }

  async findUserByEmail(email: string) {
    const rows = await this.drizzle.db
      .select()
      .from(users)
      .where(eq(users.email, email.toLowerCase()))
      .limit(1);
    return rows[0] ?? null;
  }

  async findMembership(merchantId: string, userId: string) {
    const rows = await this.drizzle.db
      .select()
      .from(merchantUsers)
      .where(and(eq(merchantUsers.merchantId, merchantId), eq(merchantUsers.userId, userId)))
      .limit(1);
    return rows[0] ?? null;
  }

  async createUserAndMembership(params: {
    email: string;
    passwordHash: string;
    merchantId: string;
    role: MerchantRole;
  }) {
    return this.drizzle.db.transaction(async (tx) => {
      const inserted = await tx
        .insert(users)
        .values({
          email: params.email.toLowerCase(),
          passwordHash: params.passwordHash,
          status: 'active',
        })
        .returning();
      const user = inserted[0];
      if (!user) {
        throw new Error('Failed to create user');
      }
      await tx.insert(merchantUsers).values({
        userId: user.id,
        merchantId: params.merchantId,
        role: params.role,
      });
      return user;
    });
  }

  async addMembership(merchantId: string, userId: string, role: MerchantRole) {
    await this.drizzle.db.insert(merchantUsers).values({
      merchantId,
      userId,
      role,
    });
  }

  async updateRole(merchantId: string, userId: string, role: MerchantRole) {
    const updated = await this.drizzle.db
      .update(merchantUsers)
      .set({ role, updatedAt: new Date() })
      .where(and(eq(merchantUsers.merchantId, merchantId), eq(merchantUsers.userId, userId)))
      .returning();
    return updated[0] ?? null;
  }

  async deleteMembership(merchantId: string, userId: string) {
    const deleted = await this.drizzle.db
      .delete(merchantUsers)
      .where(and(eq(merchantUsers.merchantId, merchantId), eq(merchantUsers.userId, userId)))
      .returning();
    return deleted[0] ?? null;
  }
}
