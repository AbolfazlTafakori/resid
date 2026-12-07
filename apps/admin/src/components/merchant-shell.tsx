'use client';

import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  AlertTriangle,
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
  Webhook,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import * as React from 'react';
import { useTheme } from '@/components/theme-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { BffApiError, bffFetch, merchantBffFetch } from '@/lib/api-client';
import { cn, toPersianDigits } from '@/lib/format';

interface MeResponse {
  user: {
    id: string;
    email: string;
    role?: 'owner' | 'merchant';
    totp_enabled: boolean;
    must_change_password?: boolean;
    totp_required?: boolean;
  };
  requires_security_setup?: boolean;
  memberships: Array<{ merchantId: string; role: string; merchantName: string }>;
}

interface PortalShellCounts {
  unmatched_count: number;
  online_devices_count: number;
  total_devices_count: number;
}

const MERCHANT_NAV_ITEMS = [
  { href: '/panel', label: 'داشبورد', icon: LayoutDashboard, exact: true },
  { href: '/panel/orders', label: 'سفارشها', icon: ShoppingBag, exact: false },
  { href: '/panel/inbound', label: 'پیامکها', icon: MessageSquare, exact: false },
  {
    href: '/panel/unmatched',
    label: 'مغایرتها',
    icon: AlertTriangle,
    exact: false,
    badgeKey: 'unmatched' as const,
  },
  { href: '/panel/cards', label: 'کارتها', icon: CreditCard, exact: false },
  {
    href: '/panel/devices',
    label: 'دستگاهها',
    icon: Smartphone,
    exact: false,
    badgeKey: 'devices' as const,
  },
  { href: '/panel/webhooks', label: 'وبهوکها', icon: Webhook, exact: false },
  { href: '/panel/api-keys', label: 'API Keys', icon: KeyRound, exact: false },
  { href: '/panel/brand', label: 'تم/برند', icon: Palette, exact: false },
  { href: '/panel/settings', label: 'تنظیمات', icon: Settings, exact: false },
  { href: '/panel/download', label: 'دانلود اپ', icon: Download, exact: false },
];

const PANEL_SEGMENT_LABELS: Record<string, string> = {
  panel: 'پنل پذیرنده',
  orders: 'سفارشها',
  inbound: 'پیامکها',
  unmatched: 'مغایرتها',
  cards: 'کارتها',
  devices: 'دستگاهها',
  webhooks: 'وبهوکها',
  'api-keys': 'API Keys',
  brand: 'تم/برند',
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
    setMobileOpen(false);
  }, [pathname]);

  const meQuery = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: () => bffFetch<MeResponse>('auth/me'),
    retry: false,
  });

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
        <div className="max-w-md rounded-2xl border bg-card p-6 text-center shadow-sm">
          <h1 className="text-lg font-bold text-foreground">پنل اختصاصی پذیرندگان</h1>
          <p className="mt-2 text-xs text-muted-foreground">
            شما با حساب مالک سامانه وارد شده‌اید و به بخش مدیریت هدایت می‌شوید.
          </p>
          <div className="mt-4 flex justify-center">
            <Link
              href="/dashboard"
              className="inline-flex h-9 items-center rounded-md bg-primary px-4 text-xs font-medium text-primary-foreground"
            >
              بازگشت به داشبورد مالک
            </Link>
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

  const renderSidebar = (isMobile: boolean) => {
    const iconOnly = !isMobile && collapsed;
    return (
      <div className="flex h-full flex-col">
        <div
          className={cn(
            'flex h-14 items-center border-b px-4',
            iconOnly ? 'justify-center px-2' : 'justify-between',
          )}
        >
          <Link href="/panel" className="flex items-center gap-2.5 overflow-hidden">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-sm">
              <Activity className="h-4 w-4" aria-hidden="true" />
            </div>
            {!iconOnly && (
              <div className="truncate">
                <p className="truncate text-sm font-bold tracking-tight text-foreground">
                  {merchantName}
                </p>
                <p className="text-[11px] text-muted-foreground">پنل پذیرنده رسید</p>
              </div>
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

        <nav aria-label="منوی پنل پذیرنده" className="flex-1 space-y-1 overflow-y-auto p-2.5">
          {MERCHANT_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = item.exact
              ? pathname === item.href
              : pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                title={iconOnly ? item.label : undefined}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'group flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  iconOnly && 'justify-center px-2',
                  active
                    ? 'bg-accent text-accent-foreground shadow-sm'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                )}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                {!iconOnly && <span className="flex-1 truncate">{item.label}</span>}
                {!iconOnly && item.badgeKey === 'unmatched' && unmatchedCount > 0 && (
                  <Badge variant="warning" className="px-1.5 py-0 text-[11px] tabular-nums">
                    {toPersianDigits(unmatchedCount)}
                  </Badge>
                )}
                {!iconOnly && item.badgeKey === 'devices' && offlineDevices > 0 && (
                  <span className="h-2 w-2 rounded-full bg-amber-500" />
                )}
              </Link>
            );
          })}
        </nav>

        <div className="space-y-2 border-t p-3">
          {!iconOnly && (
            <div className="rounded-md bg-muted/50 px-2.5 py-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <p dir="ltr" className="truncate font-mono text-[11px] text-foreground">
                  {meQuery.data?.user.email ?? '...'}
                </p>
                {meQuery.data?.user.totp_enabled && (
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                )}
              </div>
              <p className="mt-0.5 text-[11px] text-muted-foreground">پذیرنده درگاه</p>
            </div>
          )}
          <Button
            variant="outline"
            size="sm"
            aria-label="خروج"
            className={cn('w-full justify-start text-xs', iconOnly && 'justify-center px-0')}
            onClick={handleLogout}
          >
            <LogOut className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            {!iconOnly && <span>خروج</span>}
          </Button>
        </div>
      </div>
    );
  };

  return (
    <div className="flex min-h-screen bg-background">
      <aside
        className={cn(
          'hidden shrink-0 border-e bg-card transition-[width] duration-200 lg:flex lg:flex-col',
          collapsed ? 'w-16' : 'w-[250px]',
        )}
      >
        {renderSidebar(false)}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="w-[250px] border-e bg-card shadow-xl">{renderSidebar(true)}</div>
          <div
            role="presentation"
            className="flex-1 bg-black/50 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
          />
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b bg-card/95 px-4 backdrop-blur md:px-6">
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
              className="hidden lg:inline-flex"
              aria-label={collapsed ? 'گشودن منو' : 'جمع کردن منو'}
              onClick={() => setCollapsed((p) => !p)}
            >
              {collapsed ? <ChevronsLeft className="h-4 w-4" /> : <ChevronsRight className="h-4 w-4" />}
            </Button>

            <nav aria-label="مسیر" className="hidden items-center gap-1 text-xs text-muted-foreground sm:flex">
              {breadcrumbs.map((bc, idx) => (
                <React.Fragment key={bc.href}>
                  {idx > 0 && <ChevronLeft className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                  {idx === breadcrumbs.length - 1 ? (
                    <span className="font-medium text-foreground">{bc.label}</span>
                  ) : (
                    <Link href={bc.href} className="hover:text-foreground">
                      {bc.label}
                    </Link>
                  )}
                </React.Fragment>
              ))}
            </nav>
          </div>

          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={toggleTheme}
            aria-label={resolvedTheme === 'dark' ? 'تغییر به تم روشن' : 'تغییر به تم تیره'}
            className="h-8 w-8"
          >
            {resolvedTheme === 'dark' ? (
              <Sun className="h-4 w-4 text-amber-400" aria-hidden="true" />
            ) : (
              <Moon className="h-4 w-4" aria-hidden="true" />
            )}
          </Button>
        </header>

        <main id="main-content" tabIndex={-1} className="flex-1 p-4 md:p-6 focus:outline-none">
          <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h1 className="text-lg font-bold tracking-tight text-foreground md:text-xl">
                {title}
              </h1>
              {subtitle && <p className="mt-1 text-xs text-muted-foreground">{subtitle}</p>}
            </div>
            {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
          </div>
          {children}
        </main>
      </div>
    </div>
  );
}
