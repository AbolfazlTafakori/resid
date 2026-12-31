import { describe, expect, it } from 'vitest';
import {
  type AdminMeResponse,
  canOperateRole,
  formatAdminErrorFa,
  isOwnerRole,
  resolveEffectiveRole,
} from '../src/lib/admin-auth';
import { BffApiError } from '../src/lib/api-client';

const multiRoleUser: AdminMeResponse = {
  user: { id: 'u1', email: 'ops@tazhadpay.ir', role: 'owner', totp_enabled: true },
  memberships: [
    { merchantId: 'm-support', role: 'support', merchantName: 'فروشگاه پشتیبانی' },
    { merchantId: 'm-admin', role: 'admin', merchantName: 'فروشگاه ادمین' },
    { merchantId: 'm-owner', role: 'owner', merchantName: 'فروشگاه مالک' },
  ],
  tenancy_mode: 'multi',
};

describe('admin RBAC resolution', () => {
  it('resolves the highest role across memberships when no merchant scope is selected', () => {
    expect(resolveEffectiveRole(multiRoleUser)).toBe('owner');
  });

  it('scopes effective role strictly to targetMerchantId when provided', () => {
    expect(resolveEffectiveRole(multiRoleUser, 'm-support')).toBe('support');
    expect(resolveEffectiveRole(multiRoleUser, 'm-admin')).toBe('admin');
    expect(resolveEffectiveRole(multiRoleUser, 'm-owner')).toBe('owner');
    expect(resolveEffectiveRole(multiRoleUser, 'm-unknown')).toBeNull();
  });

  it('never grants admin roles to a pure merchant user or missing session', () => {
    expect(resolveEffectiveRole(undefined)).toBeNull();
    expect(
      resolveEffectiveRole({
        ...multiRoleUser,
        user: { ...multiRoleUser.user, role: 'merchant' },
      }),
    ).toBeNull();
  });

  it('enforces canOperateRole only for owner and admin', () => {
    expect(canOperateRole('owner')).toBe(true);
    expect(canOperateRole('admin')).toBe(true);
    expect(canOperateRole('support')).toBe(false);
    expect(canOperateRole(null)).toBe(false);
  });

  it('restricts isOwnerRole strictly to owner role and owner-compatible account', () => {
    expect(isOwnerRole('owner', 'owner')).toBe(true);
    expect(isOwnerRole('owner', undefined)).toBe(true);
    expect(isOwnerRole('admin', 'owner')).toBe(false);
    expect(isOwnerRole('support', 'owner')).toBe(false);
    expect(isOwnerRole('owner', 'merchant')).toBe(false);
  });
});

describe('admin error translator', () => {
  it('returns clear Persian messages for 401, 403, 404, 409 and timeouts', () => {
    expect(formatAdminErrorFa(new BffApiError(401, 'Unauthorized'))).toContain('نشست');
    expect(formatAdminErrorFa(new BffApiError(403, 'Forbidden'))).toContain('دسترسی');
    expect(formatAdminErrorFa(new BffApiError(404, 'Not Found'))).toContain('یافت نشد');
    expect(formatAdminErrorFa(new BffApiError(409, 'Conflict'))).toContain('هم‌زمان');
    expect(formatAdminErrorFa(new BffApiError(504, 'Timeout'))).toContain('مهلت');
  });

  it('hides raw stack traces or Error prefixes in fallback messages', () => {
    expect(formatAdminErrorFa(new TypeError('TypeError: cannot read x'))).toBe(
      'دریافت اطلاعات انجام نشد. دوباره تلاش کنید.',
    );
    expect(formatAdminErrorFa(new Error('کد مبلغ نامعتبر است'))).toBe('کد مبلغ نامعتبر است');
  });
});
