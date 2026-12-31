'use client';

import { useQuery } from '@tanstack/react-query';
import { BffApiError, bffFetch } from './api-client';

export type StaffRole = 'owner' | 'admin' | 'support';

export interface AdminMembership {
  merchantId: string;
  role: StaffRole;
  merchantName: string;
}

export interface AdminMeResponse {
  user: {
    id: string;
    email: string;
    role?: 'owner' | 'merchant';
    totp_enabled: boolean;
    must_change_password?: boolean;
    totp_required?: boolean;
  };
  requires_security_setup?: boolean;
  memberships: AdminMembership[];
  tenancy_mode: 'multi' | 'single';
}

export const ROLE_LABELS_FA: Record<StaffRole, string> = {
  owner: 'مالک سامانه',
  admin: 'مدیر عملیات',
  support: 'پشتیبان',
};

const ROLE_RANK: Record<StaffRole, number> = {
  support: 1,
  admin: 2,
  owner: 3,
};

/**
 * Mirrors backend RolesGuard resolution so UI controls hide/disable strictly
 * according to the authenticated operator's highest privilege within scope.
 */
export function resolveEffectiveRole(
  me: AdminMeResponse | undefined,
  targetMerchantId?: string,
): StaffRole | null {
  if (!me || me.user.role === 'merchant') return null;
  const matching = targetMerchantId
    ? me.memberships.filter((m) => m.merchantId === targetMerchantId)
    : me.memberships;

  let highest: StaffRole | null = null;
  for (const m of matching) {
    if (!highest || ROLE_RANK[m.role] > ROLE_RANK[highest]) {
      highest = m.role;
    }
  }
  return highest;
}

export function canOperateRole(role: StaffRole | null): boolean {
  return role === 'owner' || role === 'admin';
}

export function isOwnerRole(role: StaffRole | null, userRole?: 'owner' | 'merchant'): boolean {
  return role === 'owner' && (!userRole || userRole === 'owner');
}

/**
 * Shared client error translator giving operators clear Persian next steps
 * without exposing raw stack traces.
 */
export function formatAdminErrorFa(error: unknown, fallback = 'دریافت اطلاعات انجام نشد. دوباره تلاش کنید.'): string {
  if (error instanceof BffApiError) {
    if (error.status === 401) {
      return 'نشست شما منقضی شده است؛ لطفاً دوباره وارد حساب شوید.';
    }
    if (error.status === 403) {
      return 'دسترسی لازم برای این عملیات را ندارید.';
    }
    if (error.status === 404) {
      return 'رکورد مورد نظر یافت نشد یا ممکن است حذف شده باشد.';
    }
    if (error.status === 409) {
      return 'این رکورد هم‌زمان توسط کاربر دیگری تغییر کرده است. صفحه را تازه‌سازی کنید.';
    }
    if (error.status === 0 || error.status === 408 || error.status === 504) {
      return 'ارتباط با سرور یا مهلت پاسخ‌گویی به پایان رسید. اتصال را بررسی و دوباره تلاش کنید.';
    }
    if (error.detail && !/Error:|TypeError:|SyntaxError:|at \w+/.test(error.detail)) {
      return error.detail;
    }
    return `دریافت یا ثبت اطلاعات انجام نشد (کد ${error.status}). دوباره تلاش کنید.`;
  }
  if (error instanceof Error && error.message && !/Error:|TypeError:|at \w+/.test(error.message)) {
    return error.message;
  }
  return fallback;
}

export function useAdminPermissions(targetMerchantId?: string) {
  const meQuery = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: () => bffFetch<AdminMeResponse>('auth/me'),
    retry: false,
  });

  const effectiveRole = resolveEffectiveRole(meQuery.data, targetMerchantId);
  return {
    meQuery,
    me: meQuery.data,
    role: effectiveRole,
    canOperate: canOperateRole(effectiveRole),
    isOwner: isOwnerRole(effectiveRole, meQuery.data?.user.role),
    isSupportOnly: effectiveRole === 'support',
  };
}
