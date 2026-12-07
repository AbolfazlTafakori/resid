import crypto from 'node:crypto';
import { HttpStatus, Injectable, Optional } from '@nestjs/common';
import {
  ERROR_CODES,
  type InviteMerchantAccountInput,
  type InviteUserInput,
  type UpdateUserRoleInput,
} from '@resid/shared';
import { hashPassword } from '@resid/shared/server';
import { AppProblemException } from '../../common/errors/problem.exception';
import { RedisService } from '../../common/redis/redis.service';
import { TenancyService } from '../../common/tenancy/tenancy.service';
import type { AdminAuthContext } from '../../common/types/auth.types';
import { AuditService } from '../audit/audit.service';
import { UsersRepository } from './users.repository';

function generateTemporaryPassword(): string {
  return `Rm-${crypto.randomBytes(8).toString('base64url')}!`;
}

@Injectable()
export class UsersService {
  constructor(
    private readonly repo: UsersRepository,
    private readonly tenancy: TenancyService,
    private readonly audit: AuditService,
    @Optional() private readonly redis?: RedisService,
  ) {}

  async list(admin: AdminAuthContext, merchantId: string) {
    await this.assertScope(admin, merchantId);
    const rows = await this.repo.listByMerchant(merchantId);
    return {
      items: rows.map((r) => ({
        user_id: r.userId,
        email: r.email,
        user_role: r.userRole,
        status: r.status,
        totp_enabled: Boolean(r.totpSecret),
        must_change_password: r.mustChangePassword,
        totp_required: r.totpRequired,
        role: r.role,
        created_at: r.createdAt.toISOString(),
      })),
    };
  }

  async inviteMerchantAccount(
    admin: AdminAuthContext,
    merchantId: string,
    input: InviteMerchantAccountInput,
    ip: string,
  ) {
    await this.assertScope(admin, merchantId);
    const existing = await this.repo.findUserByEmail(input.email);
    if (existing) {
      throw new AppProblemException({
        status: HttpStatus.CONFLICT,
        code: ERROR_CODES.CONFLICT,
        title: 'User Email Already Registered',
        detail: 'An account with this email already exists',
      });
    }

    const tempPassword = generateTemporaryPassword();
    const user = await this.repo.createUserAndMembership({
      email: input.email,
      passwordHash: hashPassword(tempPassword),
      merchantId,
      role: input.role,
      userRole: 'merchant',
      mustChangePassword: true,
      totpRequired: true,
    });

    await this.audit.log({
      actorUserId: admin.userId,
      merchantId,
      action: 'merchant_account.invite',
      entity: 'user',
      entityId: user.id,
      before: null,
      after: { email: user.email, user_role: 'merchant', membership_role: input.role },
      ip,
    });

    return {
      user_id: user.id,
      email: user.email,
      user_role: 'merchant' as const,
      role: input.role,
      temporary_password: tempPassword,
    };
  }

  async resetMerchantUserPassword(
    admin: AdminAuthContext,
    merchantId: string,
    userId: string,
    ip: string,
  ) {
    await this.assertScope(admin, merchantId);
    const membership = await this.repo.findMembership(merchantId, userId);
    const targetUser = membership ? await this.repo.findUserById(userId) : null;
    if (!membership || !targetUser) {
      throw new AppProblemException({
        status: HttpStatus.NOT_FOUND,
        code: ERROR_CODES.NOT_FOUND,
        title: 'Merchant User Not Found',
        detail: 'Target user does not belong to this merchant',
      });
    }

    const tempPassword = generateTemporaryPassword();
    await this.repo.resetTempPassword(userId, hashPassword(tempPassword));
    await this.redis?.revokeAllUserSessions(userId);

    await this.audit.log({
      actorUserId: admin.userId,
      merchantId,
      action: 'merchant_account.reset_password',
      entity: 'user',
      entityId: userId,
      before: null,
      after: { email: targetUser.email, must_change_password: true },
      ip,
    });

    return {
      user_id: targetUser.id,
      email: targetUser.email,
      temporary_password: tempPassword,
    };
  }

  async setMerchantUserStatus(
    admin: AdminAuthContext,
    merchantId: string,
    userId: string,
    status: 'active' | 'disabled',
    ip: string,
  ) {
    await this.assertScope(admin, merchantId);
    if (userId === admin.userId && status === 'disabled') {
      throw new AppProblemException({
        status: HttpStatus.CONFLICT,
        code: ERROR_CODES.CONFLICT,
        title: 'Cannot Disable Self',
        detail: 'An operator cannot disable their own account',
      });
    }
    const membership = await this.repo.findMembership(merchantId, userId);
    const beforeUser = membership ? await this.repo.findUserById(userId) : null;
    if (!membership || !beforeUser) {
      throw new AppProblemException({
        status: HttpStatus.NOT_FOUND,
        code: ERROR_CODES.NOT_FOUND,
        title: 'Merchant User Not Found',
        detail: 'Target user does not belong to this merchant',
      });
    }

    await this.repo.setUserStatus(userId, status);
    if (status === 'disabled') {
      await this.redis?.revokeAllUserSessions(userId);
    }

    await this.audit.log({
      actorUserId: admin.userId,
      merchantId,
      action: status === 'disabled' ? 'merchant_account.disable' : 'merchant_account.enable',
      entity: 'user',
      entityId: userId,
      before: { status: beforeUser.status },
      after: { status },
      ip,
    });

    return { user_id: userId, status };
  }

  async invite(
    admin: AdminAuthContext,
    merchantId: string,
    input: InviteUserInput,
    ip: string,
  ) {
    await this.assertScope(admin, merchantId);
    const existingUser = await this.repo.findUserByEmail(input.email);

    if (existingUser) {
      const existingMembership = await this.repo.findMembership(merchantId, existingUser.id);
      if (existingMembership) {
        throw new AppProblemException({
          status: HttpStatus.CONFLICT,
          code: ERROR_CODES.CONFLICT,
          title: 'Already a Member',
          detail: 'User is already assigned to this merchant',
        });
      }
      await this.repo.addMembership(merchantId, existingUser.id, input.role);
      await this.audit.log({
        actorUserId: admin.userId,
        merchantId,
        action: 'merchant_user.invite_existing',
        entity: 'merchant_user',
        entityId: `${merchantId}:${existingUser.id}`,
        before: null,
        after: { email: existingUser.email, role: input.role },
        ip,
      });
      return {
        user_id: existingUser.id,
        email: existingUser.email,
        role: input.role,
      };
    }

    const user = await this.repo.createUserAndMembership({
      email: input.email,
      passwordHash: hashPassword(input.password),
      merchantId,
      role: input.role,
    });

    await this.audit.log({
      actorUserId: admin.userId,
      merchantId,
      action: 'merchant_user.invite',
      entity: 'merchant_user',
      entityId: `${merchantId}:${user.id}`,
      before: null,
      after: { email: user.email, role: input.role },
      ip,
    });

    return {
      user_id: user.id,
      email: user.email,
      role: input.role,
    };
  }

  private async requireMembershipChecked(
    admin: AdminAuthContext,
    merchantId: string,
    userId: string,
    checkLastOwner: boolean,
    lastOwnerTitle: string,
  ) {
    await this.assertScope(admin, merchantId);
    const before = await this.repo.findMembership(merchantId, userId);
    if (!before) {
      throw new AppProblemException({
        status: HttpStatus.NOT_FOUND,
        code: ERROR_CODES.NOT_FOUND,
        title: 'Membership Not Found',
        detail: 'User is not a member of this merchant',
      });
    }
    if (checkLastOwner && before.role === 'owner') {
      const all = await this.repo.listByMerchant(merchantId);
      if (all.filter((m) => m.role === 'owner').length <= 1) {
        throw new AppProblemException({
          status: HttpStatus.CONFLICT,
          code: ERROR_CODES.CONFLICT,
          title: lastOwnerTitle,
          detail: 'Merchant must retain at least one owner',
        });
      }
    }
    return before;
  }

  async updateRole(
    admin: AdminAuthContext,
    merchantId: string,
    userId: string,
    input: UpdateUserRoleInput,
    ip: string,
  ) {
    const before = await this.requireMembershipChecked(
      admin,
      merchantId,
      userId,
      input.role !== 'owner',
      'Cannot Demote Last Owner',
    );

    const updated = await this.repo.updateRole(merchantId, userId, input.role);
    await this.audit.log({
      actorUserId: admin.userId,
      merchantId,
      action: 'merchant_user.role_update',
      entity: 'merchant_user',
      entityId: `${merchantId}:${userId}`,
      before: { role: before.role },
      after: { role: updated?.role ?? input.role },
      ip,
    });

    return { user_id: userId, role: input.role };
  }

  async remove(admin: AdminAuthContext, merchantId: string, userId: string, ip: string) {
    const before = await this.requireMembershipChecked(
      admin,
      merchantId,
      userId,
      true,
      'Cannot Remove Last Owner',
    );

    await this.repo.deleteMembership(merchantId, userId);
    await this.audit.log({
      actorUserId: admin.userId,
      merchantId,
      action: 'merchant_user.remove',
      entity: 'merchant_user',
      entityId: `${merchantId}:${userId}`,
      before: { role: before.role },
      after: null,
      ip,
    });

    return { ok: true };
  }

  private async assertScope(admin: AdminAuthContext, merchantId: string): Promise<void> {
    await this.tenancy.resolveMerchantScope(
      merchantId,
      admin.memberships.map((m) => m.merchantId),
    );
  }
}
