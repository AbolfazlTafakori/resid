import { Injectable } from '@nestjs/common';
import { merchantUsers, users } from '@resid/db';
import type { MerchantRole, UserRole, UserStatus } from '@resid/shared';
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
        userRole: users.role,
        status: users.status,
        totpSecret: users.totpSecret,
        mustChangePassword: users.mustChangePassword,
        totpRequired: users.totpRequired,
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
    userRole?: UserRole;
    mustChangePassword?: boolean;
    totpRequired?: boolean;
  }) {
    return this.drizzle.db.transaction(async (tx) => {
      const inserted = await tx
        .insert(users)
        .values({
          email: params.email.toLowerCase(),
          passwordHash: params.passwordHash,
          role: params.userRole ?? 'owner',
          mustChangePassword: params.mustChangePassword ?? false,
          totpRequired: params.totpRequired ?? false,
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

  async findUserById(userId: string) {
    const rows = await this.drizzle.db.select().from(users).where(eq(users.id, userId)).limit(1);
    return rows[0] ?? null;
  }

  async resetTempPassword(userId: string, passwordHash: string) {
    const updated = await this.drizzle.db
      .update(users)
      .set({
        passwordHash,
        mustChangePassword: true,
        updatedAt: new Date(),
      })
      .where(eq(users.id, userId))
      .returning();
    return updated[0] ?? null;
  }

  async setUserStatus(userId: string, status: UserStatus) {
    const updated = await this.drizzle.db
      .update(users)
      .set({ status, updatedAt: new Date() })
      .where(eq(users.id, userId))
      .returning();
    return updated[0] ?? null;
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
