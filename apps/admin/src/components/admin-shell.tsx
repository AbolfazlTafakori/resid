'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  AlertTriangle,
  Bell,
  CheckCheck,
  ChevronLeft,
  ChevronsLeft,
  ChevronsRight,
  Download,
  FileText,
  Layers,
  LayoutDashboard,
  Link2,
  ListChecks,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  Receipt,
  Regex,
  Search,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Store,
  Sun,
  Webhook,
  X,
} from 'lucide-react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import * as React from 'react';
import { toast } from 'sonner';
import { useMerchantScope } from '@/components/merchant-scope';

const CommandPalette = dynamic(
  () => import('@/components/command-palette').then((m) => m.CommandPalette),
  { ssr: false },
);
import { useTheme } from '@/components/theme-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { BffApiError, bffFetch } from '@/lib/api-client';
import { cn, formatRelativeTimeFa, toPersianDigits } from '@/lib/format';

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
  tenancy_mode: 'multi' | 'single';
}

interface ShellCounts {
  unmatched_count: number;
  online_devices_count: number;
  total_devices_count: number;
}

interface AlertItem {
  id: string;
  merchant_id: string | null;
  rule: string;
  severity: 'info' | 'warning' | 'critical';
  title: string;
  message: string;
  read_at: string | null;
  created_at: string;
}

interface AlertsResponse {
  items: AlertItem[];
  total: number;
  unread_count: number;
}

const NAV_ITEMS = [
  { href: '/dashboard', label: 'داشبورد', icon: LayoutDashboard },
  { href: '/orders', label: 'سفارش‌ها', icon: ShoppingBag },
  { href: '/payment-links', label: 'لینک‌های پرداخت', icon: Link2 },
  { href: '/unmatched', label: 'صف مغایرت‌ها', icon: AlertTriangle, badgeKey: 'unmatched' as const },
  { href: '/inbound', label: 'پیامک‌های دریافتی', icon: MessageSquare },
  { href: '/sender-proposals', label: 'پیشنهاد سرشماره', icon: ListChecks },
  { href: '/webhooks', label: 'وب‌هوک‌ها و رویدادها', icon: Webhook },
  { href: '/bank-patterns', label: 'الگوها و بانک‌ها', icon: Regex },
  { href: '/devices', label: 'سلامت دستگاه‌ها', icon: Smartphone, badgeKey: 'devices' as const },
  { href: '/releases', label: 'انتشار اپلیکیشن', icon: Download },
  { href: '/merchants', label: 'فروشندگان', icon: Store },
  { href: '/plans', label: 'پلن‌ها و تعرفه', icon: Layers },
  { href: '/settlement', label: 'گزارش تسویه', icon: Receipt },
  { href: '/audit', label: 'گزارش ممیزی', icon: FileText },
];

const SEGMENT_LABELS: Record<string, string> = {
  dashboard: 'داشبورد',
  orders: 'سفارش‌ها',
  'payment-links': 'لینک‌های پرداخت',
  unmatched: 'صف مغایرت‌ها',
  inbound: 'پیامک‌های دریافتی',
  'sender-proposals': 'پیشنهاد سرشماره',
  webhooks: 'وب‌هوک‌ها و رویدادها',
  'bank-patterns': 'الگوها و بانک‌ها',
  devices: 'سلامت دستگاه‌ها',
  releases: 'انتشار اپلیکیشن',
  'first-setup': 'امنیت اولیه',
  merchants: 'فروشندگان',
  users: 'کاربران پذیرنده',
  plans: 'پلن‌ها و تعرفه',
  settlement: 'گزارش تسویه',
  audit: 'گزارش ممیزی',
  cards: 'کارت‌های بانکی',
  'api-keys': 'کلیدهای API',
  settings: 'تنظیمات',
};

const ROLE_FA: Record<string, string> = {
  owner: 'مالک',
  admin: 'مدیر',
  support: 'پشتیبان',
};

export function AdminShell({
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
  const qc = useQueryClient();
  const { resolvedTheme, toggleTheme } = useTheme();
  const { merchantId, setMerchantId } = useMerchantScope();
  const [collapsed, setCollapsed] = React.useState(false);
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [paletteOpen, setPaletteOpen] = React.useState(false);
  const [alertsOpen, setAlertsOpen] = React.useState(false);
  const alertsRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    const saved = window.localStorage.getItem('resid-sidebar-collapsed');
    if (saved === 'true') setCollapsed(true);
  }, []);

  React.useEffect(() => {
    setMobileOpen(false);
    setAlertsOpen(false);
  }, [pathname]);

  React.useEffect(() => {
    if (!alertsOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      if (alertsRef.current && !alertsRef.current.contains(e.target as Node)) {
        setAlertsOpen(false);
      }
    };
    window.addEventListener('mousedown', onMouseDown);
    return () => window.removeEventListener('mousedown', onMouseDown);
  }, [alertsOpen]);

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        setAlertsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      window.localStorage.setItem('resid-sidebar-collapsed', String(next));
      return next;
    });
  };

  const meQuery = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: () => bffFetch<MeResponse>('auth/me'),
    retry: false,
  });

  const securityReady = Boolean(meQuery.data && !meQuery.data.requires_security_setup);
  const isOwnerRole = meQuery.data?.user.role !== 'merchant';

  const countsQuery = useQuery({
    queryKey: ['orders', 'summary', merchantId],
    enabled: securityReady && isOwnerRole,
    queryFn: () => {
      const qs = merchantId ? `?merchant_id=${encodeURIComponent(merchantId)}` : '';
      return bffFetch<ShellCounts>(`orders/summary${qs}`);
    },
    refetchInterval: 30_000,
  });

  const alertsQuery = useQuery({
    queryKey: ['admin-alerts', merchantId],
    enabled: securityReady && isOwnerRole,
    queryFn: () => {
      const qs = new URLSearchParams({ page: '1', limit: '10' });
      if (merchantId) qs.set('merchant_id', merchantId);
      return bffFetch<AlertsResponse>(`alerts?${qs.toString()}`);
    },
    refetchInterval: 30_000,
  });

  const markAlertReadMutation = useMutation({
    mutationFn: (alertId: string) =>
      bffFetch(`alerts/${alertId}/read`, { method: 'POST' }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin-alerts'] }),
  });

  const markAllAlertsReadMutation = useMutation({
    mutationFn: () => bffFetch('alerts/read-all', { method: 'POST' }),
    onSuccess: () => {
      toast.success('تمام هشدارها خوانده شد');
      void qc.invalidateQueries({ queryKey: ['admin-alerts'] });
    },
  });

  const breadcrumbs = React.useMemo(() => {
    const parts = pathname.split('/').filter(Boolean);
    const items: Array<{ href: string; label: string }> = [{ href: '/dashboard', label: 'خانه' }];
    let acc = '';
    for (const seg of parts) {
      acc += `/${seg}`;
      const mapped = SEGMENT_LABELS[seg];
      items.push({
        href: acc,
        label: mapped ?? (seg.length > 14 ? `${seg.slice(0, 8)}...` : seg),
      });
    }
    return items;
  }, [pathname]);

  React.useEffect(() => {
    if (meQuery.error instanceof BffApiError && meQuery.error.status === 401) {
      router.replace('/login?reason=expired');
    } else if (meQuery.data?.requires_security_setup) {
      router.replace('/first-setup');
    } else if (meQuery.data?.user.role === 'merchant') {
      router.replace('/panel');
    } else if (
      countsQuery.error instanceof BffApiError &&
      countsQuery.error.status === 403 &&
      (countsQuery.error.code === 'PASSWORD_CHANGE_REQUIRED' ||
        countsQuery.error.code === 'TOTP_ENROLLMENT_REQUIRED')
    ) {
      router.replace('/first-setup');
    }
  }, [meQuery.error, meQuery.data?.requires_security_setup, meQuery.data?.user.role, countsQuery.error, router]);

  const memberships = meQuery.data?.memberships ?? [];
  React.useEffect(() => {
    if (meQuery.data?.tenancy_mode === 'single' && memberships.length > 0 && !merchantId) {
      const first = memberships[0];
      if (first) setMerchantId(first.merchantId);
    }
  }, [meQuery.data?.tenancy_mode, memberships, merchantId, setMerchantId]);

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.replace('/login');
  };

  if (meQuery.data?.user.role === 'merchant') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6">
        <div className="max-w-md rounded-2xl border bg-card p-6 text-center shadow-sm">
          <h1 className="text-lg font-bold text-foreground">دسترسی محدود به مالک سامانه</h1>
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
            حساب شما از نوع پذیرنده است و اجازه ورود به بخش مدیریت کل را ندارد.
          </p>
          <div className="mt-5 flex justify-center gap-2">
            <Link
              href="/panel"
              className="inline-flex h-9 items-center rounded-md bg-primary px-4 text-xs font-medium text-primary-foreground"
            >
              رفتن به پنل پذیرنده
            </Link>
            <Button type="button" variant="outline" size="sm" onClick={handleLogout}>
              خروج
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const unmatchedCount = countsQuery.data?.unmatched_count ?? 0;
  const offlineDevices =
    countsQuery.data !== undefined
      ? Math.max(0, countsQuery.data.total_devices_count - countsQuery.data.online_devices_count)
      : 0;
  const activeMembership =
    memberships.find((m) => m.merchantId === merchantId) ?? memberships[0];

  const renderSidebarBody = (isMobile: boolean) => {
    const iconOnly = !isMobile && collapsed;
    return (
      <div className="flex h-full flex-col">
        <div className={cn('flex h-14 items-center border-b px-4', iconOnly ? 'justify-center px-2' : 'justify-between')}>
          <Link href="/dashboard" className="flex items-center gap-2.5 overflow-hidden">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-sm">
              <Activity className="h-4 w-4" aria-hidden="true" />
            </div>
            {!iconOnly && (
              <div className="truncate">
                <p className="text-sm font-bold tracking-tight text-foreground">درگاه رسید</p>
                <p className="text-[11px] text-muted-foreground">کارت‌به‌کارت خودکار</p>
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

        {!iconOnly && memberships.length > 0 && (
          <div className="border-b px-3 py-3">
            <label htmlFor={isMobile ? 'merchant-switch-mobile' : 'merchant-switch'} className="mb-1 block text-[11px] font-medium text-muted-foreground">
              {meQuery.data?.tenancy_mode === 'single' ? 'فروشگاه فعال' : 'فیلتر فروشنده'}
            </label>
            <select
              id={isMobile ? 'merchant-switch-mobile' : 'merchant-switch'}
              value={merchantId}
              disabled={meQuery.data?.tenancy_mode === 'single' && memberships.length === 1}
              onChange={(e) => setMerchantId(e.target.value)}
              className="h-8 w-full rounded-md border border-input bg-background px-2.5 text-xs font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-80"
            >
              {meQuery.data?.tenancy_mode !== 'single' && (
                <option value="">همه فروشندگان ({toPersianDigits(memberships.length)})</option>
              )}
              {memberships.map((m) => (
                <option key={m.merchantId} value={m.merchantId}>
                  {m.merchantName}
                </option>
              ))}
            </select>
          </div>
        )}

        <nav aria-label="ناوبری اصلی" className="flex-1 space-y-1 overflow-y-auto p-2.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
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
                  <span
                    className="h-2 w-2 rounded-full bg-amber-500"
                    title={`${toPersianDigits(offlineDevices)} دستگاه آفلاین یا ناپایدار`}
                  />
                )}
              </Link>
            );
          })}
        </nav>

        <div className="border-t p-3 space-y-2">
          {!iconOnly && (
            <div className="rounded-md bg-muted/50 px-2.5 py-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <p dir="ltr" className="truncate font-mono text-[11px] text-foreground">
                  {meQuery.data?.user.email ?? '...'}
                </p>
                {meQuery.data?.user.totp_enabled && (
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-primary" aria-label="ورود دو مرحله‌ای فعال" />
                )}
              </div>
              {activeMembership && (
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  نقش: {ROLE_FA[activeMembership.role] ?? activeMembership.role}
                </p>
              )}
            </div>
          )}
          <Button
            variant="outline"
            size="sm"
            aria-label="خروج از حساب کاربری"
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
      {/* Desktop Collapsible Sidebar */}
      <aside
        className={cn(
          'hidden shrink-0 border-e bg-card transition-[width] duration-200 lg:flex lg:flex-col',
          collapsed ? 'w-16' : 'w-[260px]',
        )}
      >
        {renderSidebarBody(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="w-[260px] border-e bg-card shadow-xl">{renderSidebarBody(true)}</div>
          <div
            role="presentation"
            className="flex-1 bg-black/50 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
          />
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Topbar 56px */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b bg-card/95 px-4 backdrop-blur md:px-6">
          <div className="flex min-w-0 items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="lg:hidden"
              aria-label="باز کردن منوی ناوبری"
              onClick={() => setMobileOpen(true)}
            >
              <Menu className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="hidden lg:inline-flex"
              aria-label={collapsed ? 'گشودن منوی کناری' : 'جمع کردن منوی کناری'}
              onClick={toggleCollapsed}
            >
              {collapsed ? <ChevronsLeft className="h-4 w-4" /> : <ChevronsRight className="h-4 w-4" />}
            </Button>

            <nav aria-label="مسیر صفحه" className="hidden min-w-0 items-center gap-1 text-xs text-muted-foreground sm:flex">
              {breadcrumbs.map((bc, idx) => (
                <React.Fragment key={bc.href}>
                  {idx > 0 && <ChevronLeft className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                  {idx === breadcrumbs.length - 1 ? (
                    <span className="truncate font-medium text-foreground">{bc.label}</span>
                  ) : (
                    <Link href={bc.href} className="truncate hover:text-foreground">
                      {bc.label}
                    </Link>
                  )}
                </React.Fragment>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setPaletteOpen(true)}
              title="جستجو و دستورات سریع (Ctrl+K)"
              className="h-8 gap-2 whitespace-nowrap px-2.5 text-xs text-muted-foreground"
            >
              <Search className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden md:inline">جستجو و دستورات...</span>
              <kbd dir="ltr" className="hidden rounded border bg-muted px-1.5 py-0.5 font-mono text-[10px] sm:inline">
                Ctrl+K
              </kbd>
            </Button>

            {/* Operational Alert Center (Bell) */}
            <div ref={alertsRef} className="relative">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="هشدارهای عملیاتی سیستم"
                aria-expanded={alertsOpen}
                onClick={() => setAlertsOpen((prev) => !prev)}
                className="relative h-8 w-8"
              >
                <Bell className="h-4 w-4" aria-hidden="true" />
                {(alertsQuery.data?.unread_count ?? 0) > 0 && (
                  <span className="absolute -end-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold text-destructive-foreground tabular-nums">
                    {toPersianDigits(alertsQuery.data?.unread_count ?? 0)}
                  </span>
                )}
              </Button>

              {alertsOpen && (
                <div className="absolute end-0 top-10 z-50 w-80 sm:w-96 rounded-xl border bg-card p-3 shadow-xl">
                  <div className="mb-2 flex items-center justify-between border-b pb-2">
                    <span className="text-xs font-bold text-foreground">مرکز هشدارهای عملیاتی</span>
                    {(alertsQuery.data?.unread_count ?? 0) > 0 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 gap-1 px-2 text-[11px]"
                        onClick={() => markAllAlertsReadMutation.mutate()}
                      >
                        <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>خواندن همه</span>
                      </Button>
                    )}
                  </div>
                  {(alertsQuery.data?.items ?? []).length === 0 ? (
                    <p className="py-6 text-center text-xs text-muted-foreground">
                      هشداری ثبت نشده است.
                    </p>
                  ) : (
                    <div className="max-h-80 space-y-2 overflow-y-auto">
                      {(alertsQuery.data?.items ?? []).map((al) => (
                        <div
                          key={al.id}
                          className={cn(
                            'rounded-lg border p-2.5 text-xs transition-colors',
                            !al.read_at ? 'bg-accent/50 border-primary/30' : 'bg-background',
                          )}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              <Badge
                                variant={
                                  al.severity === 'critical'
                                    ? 'destructive'
                                    : al.severity === 'warning'
                                      ? 'warning'
                                      : 'info'
                                }
                                className="px-1.5 py-0 text-[10px]"
                              >
                                {al.severity === 'critical'
                                  ? 'بحرانی'
                                  : al.severity === 'warning'
                                    ? 'هشدار'
                                    : 'اطلاع'}
                              </Badge>
                              <span className="font-semibold text-foreground">{al.title}</span>
                            </div>
                            <span className="shrink-0 text-[10px] text-muted-foreground">
                              {formatRelativeTimeFa(al.created_at)}
                            </span>
                          </div>
                          <p className="mt-1 leading-relaxed text-muted-foreground">{al.message}</p>
                          {!al.read_at && (
                            <div className="mt-1.5 flex justify-end">
                              <button
                                type="button"
                                onClick={() => markAlertReadMutation.mutate(al.id)}
                                className="text-[11px] font-medium text-primary hover:underline"
                              >
                                علامت به‌عنوان خوانده‌شده
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={toggleTheme}
              aria-label={resolvedTheme === 'dark' ? 'تغییر به تم روشن' : 'تغییر به تم تیره'}
              title={resolvedTheme === 'dark' ? 'تم روشن' : 'تم تیره'}
              className="h-8 w-8"
            >
              {resolvedTheme === 'dark' ? (
                <Sun className="h-4 w-4 text-amber-400" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4" aria-hidden="true" />
              )}
            </Button>
          </div>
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

      {paletteOpen && (
        <CommandPalette
          open={paletteOpen}
          onOpenChange={setPaletteOpen}
          merchants={memberships.map((m) => ({
            merchantId: m.merchantId,
            merchantName: m.merchantName,
          }))}
          onSelectMerchant={setMerchantId}
        />
      )}
    </div>
  );
}
