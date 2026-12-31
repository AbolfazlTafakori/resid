'use client';

import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  BarChart3,
  CircleUserRound,
  ChevronLeft,
  ChevronsLeft,
  ChevronsRight,
  CreditCard,
  Download,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  Palette,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Sun,
  Wallet,
  Webhook,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import * as React from 'react';
import { useTheme } from '@/components/theme-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { AdminMeResponse } from '@/lib/admin-auth';
import { BffApiError, bffFetch, merchantBffFetch } from '@/lib/api-client';
import { cn, toPersianDigits } from '@/lib/format';

export function useMerchantProfile() {
  return useQuery({
    queryKey: ['auth', 'me'],
    queryFn: () => bffFetch<AdminMeResponse>('auth/me'),
    retry: false,
  });
}

interface PortalShellCounts {
  unmatched_count: number;
  online_devices_count: number;
  total_devices_count: number;
}

interface MerchantNavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  exact: boolean;
  badgeKey?: 'unmatched' | 'devices';
}

const MERCHANT_NAV_GROUPS: Array<{ title: string; items: MerchantNavItem[] }> = [
  {
    title: 'عملکرد و تراکنش‌ها',
    items: [
      { href: '/panel', label: 'داشبورد', icon: LayoutDashboard, exact: true },
      { href: '/panel/orders', label: 'سفارش‌ها', icon: ShoppingBag, exact: false },
      { href: '/panel/sales', label: 'گزارش فروش', icon: BarChart3, exact: false },
      { href: '/panel/settlement', label: 'گزارش تسویه', icon: Wallet, exact: false },
    ],
  },
  {
    title: 'واریز و تطبیق',
    items: [
      { href: '/panel/cards', label: 'کارت‌های بانکی', icon: CreditCard, exact: false },
      {
        href: '/panel/devices',
        label: 'دستگاه‌های رله',
        icon: Smartphone,
        exact: false,
        badgeKey: 'devices',
      },
      { href: '/panel/inbound', label: 'پیامک‌ها و اعلان‌ها', icon: MessageSquare, exact: false },
      {
        href: '/panel/unmatched',
        label: 'مغایرت‌ها',
        icon: AlertTriangle,
        exact: false,
        badgeKey: 'unmatched',
      },
    ],
  },
  {
    title: 'درگاه و اتصال',
    items: [
      { href: '/panel/webhooks', label: 'وب‌هوک‌ها', icon: Webhook, exact: false },
      { href: '/panel/api-keys', label: 'کلیدهای API', icon: KeyRound, exact: false },
    ],
  },
  {
    title: 'حساب و فروشگاه',
    items: [
      { href: '/panel/account', label: 'حساب کاربری', icon: CircleUserRound, exact: false },
      { href: '/panel/settings', label: 'تنظیمات فروشگاه', icon: Settings, exact: false },
      { href: '/panel/brand', label: 'ظاهر صفحه پرداخت', icon: Palette, exact: false },
      { href: '/panel/download', label: 'دانلود اپ اندروید', icon: Download, exact: false },
    ],
  },
];

const PANEL_SEGMENT_LABELS: Record<string, string> = {
  panel: 'پنل پذیرنده',
  account: 'حساب کاربری',
  settlement: 'گزارش تسویه',
  sales: 'فروش',
  orders: 'سفارش‌ها',
  inbound: 'پیامک‌ها',
  unmatched: 'مغایرت‌ها',
  cards: 'کارت‌های بانکی',
  devices: 'دستگاه‌های رله',
  webhooks: 'وب‌هوک‌ها',
  'api-keys': 'کلیدهای API',
  brand: 'ظاهر صفحه پرداخت',
  settings: 'تنظیمات',
  download: 'دانلود اپ',
};

export function MerchantShell({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { resolvedTheme, toggleTheme } = useTheme();
  const [collapsed, setCollapsed] = React.useState(false);
  const [mobileOpen, setMobileOpen] = React.useState(false);

  React.useEffect(() => {
    const saved = window.localStorage.getItem('resid-merchant-sidebar-collapsed');
    if (saved === 'true') setCollapsed(true);
  }, []);

  React.useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      window.localStorage.setItem('resid-merchant-sidebar-collapsed', String(next));
      return next;
    });
  };

  const meQuery = useMerchantProfile();

  const isMerchant = meQuery.data?.user.role === 'merchant';
  const securityReady = Boolean(meQuery.data && !meQuery.data.requires_security_setup && isMerchant);

  const countsQuery = useQuery({
    queryKey: ['merchant-portal', 'summary-counts'],
    enabled: securityReady,
    queryFn: () => merchantBffFetch<PortalShellCounts>('summary'),
    refetchInterval: 30_000,
  });

  React.useEffect(() => {
    if (meQuery.error instanceof BffApiError && meQuery.error.status === 401) {
      router.replace('/panel/login?reason=expired');
    } else if (meQuery.data?.requires_security_setup) {
      router.replace('/first-setup');
    } else if (meQuery.data && meQuery.data.user.role === 'owner') {
      router.replace('/dashboard');
    }
  }, [meQuery.error, meQuery.data, router]);

  const breadcrumbs = React.useMemo(() => {
    const parts = pathname.split('/').filter(Boolean);
    const items: Array<{ href: string; label: string }> = [];
    let acc = '';
    for (const seg of parts) {
      acc += `/${seg}`;
      items.push({ href: acc, label: PANEL_SEGMENT_LABELS[seg] ?? seg });
    }
    return items;
  }, [pathname]);

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.replace('/panel/login');
  };

  if (meQuery.data && !isMerchant) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6">
        <div className="max-w-md rounded-2xl border bg-card p-6 text-center shadow-card">
          <h1 className="text-lg font-bold text-foreground">پنل اختصاصی پذیرندگان</h1>
          <p className="mt-2 text-xs text-muted-foreground">
            شما با حساب مالک سامانه وارد شده‌اید و به بخش مدیریت هدایت می‌شوید.
          </p>
          <div className="mt-4 flex justify-center">
            <Button size="sm" asChild>
              <Link href="/dashboard">بازگشت به داشبورد مالک</Link>
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const merchantName = meQuery.data?.memberships[0]?.merchantName ?? 'فروشگاه من';
  const unmatchedCount = countsQuery.data?.unmatched_count ?? 0;
  const offlineDevices =
    countsQuery.data !== undefined
      ? Math.max(0, countsQuery.data.total_devices_count - countsQuery.data.online_devices_count)
      : 0;
  const userInitial = (meQuery.data?.user.email.slice(0, 1) || 'M').toUpperCase();

  const renderSidebar = (isMobile: boolean) => {
    const iconOnly = !isMobile && collapsed;
    return (
      <div className="flex h-full flex-col bg-card">
        <div
          className={cn(
            'flex h-14 items-center border-b border-border/75 px-4',
            iconOnly ? 'justify-center px-2' : 'justify-between',
          )}
        >
          <Link href="/panel" className="flex items-center gap-2.5 overflow-hidden">
            {iconOnly ? (
              <img
                src="/brand/tazhadpay-emblem.png"
                alt="نشان رسمی TazhadPAY"
                className="h-8 w-auto shrink-0 object-contain"
              />
            ) : (
              <>
                <img
                  src="/brand/tazhadpay-emblem.png"
                  alt="نشان رسمی TazhadPAY"
                  className="h-7 w-auto shrink-0 object-contain"
                />
                <div className="truncate">
                  <p className="truncate text-sm font-bold tracking-tight text-foreground">
                    {merchantName}
                  </p>
                  <p className="text-[11px] text-muted-foreground">پنل پذیرنده TazhadPAY</p>
                </div>
              </>
            )}
          </Link>
          {isMobile && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="بستن منو"
              onClick={() => setMobileOpen(false)}
            >
              <X className="h-4 w-4" />
            </Button>
          )}
        </div>

        <nav aria-label="منوی پنل پذیرنده" className="flex-1 space-y-4 overflow-y-auto px-2.5 py-3">
          {MERCHANT_NAV_GROUPS.map((group) => (
            <div key={group.title} className="space-y-1">
              {!iconOnly && (
                <p className="px-3 pb-0.5 text-[10px] font-semibold tracking-wide text-muted-foreground/80">
                  {group.title}
                </p>
              )}
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = item.exact
                  ? pathname === item.href
                  : pathname === item.href || pathname.startsWith(`${item.href}/`);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    title={iconOnly ? item.label : undefined}
                    aria-label={item.label}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'group flex items-center gap-3 rounded-lg px-3 py-2 text-[13px] font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      iconOnly && 'justify-center px-2',
                      active
                        ? 'bg-primary/10 text-primary font-semibold shadow-[inset_0_0_0_1px_hsl(var(--primary)/0.16)]'
                        : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
                    )}
                  >
                    <Icon
                      className={cn(
                        'h-4 w-4 shrink-0 transition-colors',
                        active ? 'text-primary' : 'text-muted-foreground group-hover:text-foreground',
                      )}
                      aria-hidden="true"
                    />
                    {!iconOnly && <span className="flex-1 truncate">{item.label}</span>}
                    {!iconOnly && item.badgeKey === 'unmatched' && unmatchedCount > 0 && (
                      <Badge variant="warning" className="px-1.5 py-0 text-[10px] tabular-nums">
                        {toPersianDigits(unmatchedCount)}
                      </Badge>
                    )}
                    {!iconOnly && item.badgeKey === 'devices' && offlineDevices > 0 && (
                      <span className="h-2 w-2 rounded-full bg-amber-500 ring-2 ring-amber-500/25" />
                    )}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="space-y-2 border-t border-border/75 p-3">
          {!iconOnly && (
            <Link href="/panel/account" className="flex items-center gap-2.5 rounded-xl border border-border/70 bg-muted/40 px-2.5 py-2 text-xs hover:border-primary/40">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/12 font-mono text-xs font-bold text-primary">
                {userInitial}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1.5">
                  <p dir="ltr" className="truncate font-mono text-[11px] font-medium text-foreground">
                    {meQuery.data?.user.email ?? '...'}
                  </p>
                  {meQuery.data?.user.totp_enabled && (
                    <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                  )}
                </div>
                <p className="mt-0.5 text-[10px] text-muted-foreground">پذیرنده درگاه</p>
              </div>
            </Link>
          )}
          <Button
            variant="outline"
            size="sm"
            aria-label="خروج"
            className={cn(
              'w-full justify-start text-xs text-muted-foreground hover:text-destructive hover:border-destructive/35 hover:bg-destructive/5',
              iconOnly && 'justify-center px-0',
            )}
            onClick={handleLogout}
          >
            <LogOut className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            {!iconOnly && <span>خروج از حساب</span>}
          </Button>
        </div>
      </div>
    );
  };

  return (
    <div className="flex min-h-screen bg-background">
      <aside
        className={cn(
          'hidden shrink-0 border-e border-border/80 bg-card transition-[width] duration-200 lg:flex lg:flex-col',
          collapsed ? 'w-[68px]' : 'w-[260px]',
        )}
      >
        {renderSidebar(false)}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="w-[264px] border-e border-border bg-card shadow-elevated">
            {renderSidebar(true)}
          </div>
          <div
            role="presentation"
            className="flex-1 bg-slate-950/50 backdrop-blur-[2px]"
            onClick={() => setMobileOpen(false)}
          />
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-border/75 bg-card/85 px-4 backdrop-blur-md md:px-6">
          <div className="flex min-w-0 items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="lg:hidden"
              aria-label="باز کردن منو"
              onClick={() => setMobileOpen(true)}
            >
              <Menu className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="hidden h-8 w-8 text-muted-foreground hover:text-foreground lg:inline-flex"
              aria-label={collapsed ? 'گشودن منو' : 'جمع کردن منو'}
              onClick={toggleCollapsed}
            >
              {collapsed ? <ChevronsLeft className="h-4 w-4" /> : <ChevronsRight className="h-4 w-4" />}
            </Button>

            <nav aria-label="مسیر" className="hidden items-center gap-1.5 text-xs text-muted-foreground sm:flex">
              {breadcrumbs.map((bc, idx) => (
                <React.Fragment key={bc.href}>
                  {idx > 0 && <ChevronLeft className="h-3.5 w-3.5 shrink-0 opacity-60" aria-hidden="true" />}
                  {idx === breadcrumbs.length - 1 ? (
                    <span className="font-semibold text-foreground">{bc.label}</span>
                  ) : (
                    <Link href={bc.href} className="transition-colors hover:text-foreground">
                      {bc.label}
                    </Link>
                  )}
                </React.Fragment>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-2">
            {countsQuery.data && (
              <Badge
                dot
                variant={offlineDevices === 0 && countsQuery.data.total_devices_count > 0 ? 'success' : 'secondary'}
                className="hidden sm:inline-flex"
              >
                {toPersianDigits(countsQuery.data.online_devices_count)} از{' '}
                {toPersianDigits(countsQuery.data.total_devices_count)} دستگاه آنلاین
              </Badge>
            )}
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={toggleTheme}
              aria-label={resolvedTheme === 'dark' ? 'تغییر به تم روشن' : 'تغییر به تم تیره'}
              className="h-8 w-8 rounded-lg border border-transparent hover:border-border/70"
            >
              {resolvedTheme === 'dark' ? (
                <Sun className="h-4 w-4 text-amber-400" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4" aria-hidden="true" />
              )}
            </Button>
          </div>
        </header>

        <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-[1440px] flex-1 p-4 md:p-6 focus:outline-none">
          <div className="mb-6 flex flex-wrap items-start justify-between gap-4 border-b border-border/60 pb-5">
            <div className="min-w-0">
              <h1 className="text-lg font-bold tracking-tight text-foreground md:text-[22px]">
                {title}
              </h1>
              {subtitle && (
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{subtitle}</p>
              )}
            </div>
            {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
          </div>
          {children}
        </main>
      </div>
    </div>
  );
}
