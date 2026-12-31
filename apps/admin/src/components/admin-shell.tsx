'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  CheckCheck,
  ChevronDown,
  ChevronLeft,
  ChevronsLeft,
  ChevronsRight,
  CreditCard,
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
  QrCode,
  Receipt,
  Regex,
  Search,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Store,
  Sun,
  User,
  UserCheck,
  Webhook,
  X,
} from 'lucide-react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import * as React from 'react';
import { toast } from 'sonner';
import { useMerchantScope } from '@/components/merchant-scope';
import { useTheme } from '@/components/theme-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { type AdminMeResponse, resolveEffectiveRole, ROLE_LABELS_FA } from '@/lib/admin-auth';
import { BffApiError, bffFetch } from '@/lib/api-client';
import { cn, formatRelativeTimeFa, toPersianDigits } from '@/lib/format';

const CommandPalette = dynamic(
  () => import('@/components/command-palette').then((m) => m.CommandPalette),
  { ssr: false },
);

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

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badgeKey?: 'unmatched' | 'devices';
}

const NAV_GROUPS: Array<{ title: string; items: NavItem[] }> = [
  {
    title: 'نمای کلی',
    items: [
      { href: '/dashboard', label: 'داشبورد', icon: LayoutDashboard },
      { href: '/orders', label: 'سفارش‌ها', icon: ShoppingBag },
      { href: '/payment-links', label: 'لینک‌های پرداخت', icon: Link2 },
      { href: '/crypto-deposits', label: 'واریزهای رمزارزی', icon: QrCode },
      { href: '/payment-pages', label: 'صفحه‌های پرداخت', icon: QrCode },
    ],
  },
  {
    title: 'عملیات و پایش',
    items: [
      { href: '/unmatched', label: 'صف مغایرت‌ها', icon: AlertTriangle, badgeKey: 'unmatched' },
      { href: '/inbound', label: 'پیامک‌های دریافتی', icon: MessageSquare },
      { href: '/sender-proposals', label: 'پیشنهاد سرشماره', icon: ListChecks },
      { href: '/webhooks', label: 'وب‌هوک‌ها و رویدادها', icon: Webhook },
    ],
  },
  {
    title: 'زیرساخت و دستگاه‌ها',
    items: [
      { href: '/bank-patterns', label: 'الگوها و بانک‌ها', icon: Regex },
      { href: '/devices', label: 'سلامت دستگاه‌ها', icon: Smartphone, badgeKey: 'devices' },
      { href: '/releases', label: 'انتشار اپلیکیشن', icon: Download },
    ],
  },
  {
    title: 'فروشندگان و مالی',
    items: [
      { href: '/sales', label: 'حسابداری و فروش', icon: BarChart3 },
      { href: '/bank-accounts', label: 'مرکز حساب‌های بانکی', icon: CreditCard },
      { href: '/merchants', label: 'فروشندگان', icon: Store },
      { href: '/plans', label: 'پلن‌ها و تعرفه', icon: Layers },
      { href: '/settlement', label: 'گزارش تسویه', icon: Receipt },
      { href: '/audit', label: 'گزارش ممیزی', icon: FileText },
    ],
  },
];

const SEGMENT_LABELS: Record<string, string> = {
  sales: 'حسابداری و فروش',
  'bank-accounts': 'مرکز حساب‌های بانکی',
  dashboard: 'داشبورد',
  orders: 'سفارش‌ها',
  'payment-links': 'لینک‌های پرداخت',
  'payment-pages': 'صفحه‌های پرداخت',
  'crypto-deposits': 'واریزهای رمزارزی',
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
  const [accountOpen, setAccountOpen] = React.useState(false);
  const [openNavGroups, setOpenNavGroups] = React.useState<Record<string, boolean>>(() =>
    Object.fromEntries(NAV_GROUPS.map((group, index) => [group.title, index === 0])),
  );

  const alertsRef = React.useRef<HTMLDivElement | null>(null);
  const accountRef = React.useRef<HTMLDivElement | null>(null);
  const mobileMenuBtnRef = React.useRef<HTMLButtonElement | null>(null);
  const wasMobileOpenRef = React.useRef(false);

  React.useEffect(() => {
    const saved = window.localStorage.getItem('resid-sidebar-collapsed');
    if (saved === 'true') setCollapsed(true);
  }, []);

  React.useEffect(() => {
    setMobileOpen(false);
    setAlertsOpen(false);
    setAccountOpen(false);
  }, [pathname]);

  // Keep the current section visible while allowing the rest of the navigation
  // to stay compact. Users can still open more than one group when needed.
  React.useEffect(() => {
    const activeGroup = NAV_GROUPS.find((group) =>
      group.items.some((item) => pathname === item.href || pathname.startsWith(`${item.href}/`)),
    );
    if (activeGroup) {
      setOpenNavGroups((previous) => ({ ...previous, [activeGroup.title]: true }));
    }
  }, [pathname]);

  React.useEffect(() => {
    if (wasMobileOpenRef.current && !mobileOpen) {
      mobileMenuBtnRef.current?.focus();
    }
    wasMobileOpenRef.current = mobileOpen;
  }, [mobileOpen]);

  React.useEffect(() => {
    if (!alertsOpen && !accountOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      if (alertsRef.current && !alertsRef.current.contains(e.target as Node)) {
        setAlertsOpen(false);
      }
      if (accountRef.current && !accountRef.current.contains(e.target as Node)) {
        setAccountOpen(false);
      }
    };
    window.addEventListener('mousedown', onMouseDown);
    return () => window.removeEventListener('mousedown', onMouseDown);
  }, [alertsOpen, accountOpen]);

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        setAlertsOpen(false);
        setAccountOpen(false);
        setMobileOpen(false);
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
    queryFn: () => bffFetch<AdminMeResponse>('auth/me'),
    retry: false,
  });

  const securityReady = Boolean(meQuery.data && !meQuery.data.requires_security_setup);
  const isStaff = Boolean(meQuery.data && meQuery.data.user.role !== 'merchant');

  const countsQuery = useQuery({
    queryKey: ['orders', 'summary', merchantId],
    enabled: securityReady && isStaff,
    queryFn: () => {
      const qs = merchantId ? `?merchant_id=${encodeURIComponent(merchantId)}` : '';
      return bffFetch<ShellCounts>(`orders/summary${qs}`);
    },
    refetchInterval: 30_000,
  });

  const alertsQuery = useQuery({
    queryKey: ['admin-alerts', merchantId],
    enabled: securityReady && isStaff,
    queryFn: () => {
      const qs = new URLSearchParams({ page: '1', limit: '10' });
      if (merchantId) qs.set('merchant_id', merchantId);
      return bffFetch<AlertsResponse>(`alerts?${qs.toString()}`);
    },
    refetchInterval: 30_000,
  });

  const markAlertReadMutation = useMutation({
    mutationFn: (alertId: string) => bffFetch(`alerts/${alertId}/read`, { method: 'POST' }),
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
  }, [
    meQuery.error,
    meQuery.data?.requires_security_setup,
    meQuery.data?.user.role,
    countsQuery.error,
    router,
  ]);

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

  if (meQuery.isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6">
        <div className="w-full max-w-sm space-y-4 rounded-2xl border bg-card p-6 text-center shadow-card">
          <img
            src="/brand/tazhadpay-emblem.png"
            alt="نشان رسمی TazhadPAY"
            className="mx-auto h-10 w-auto object-contain"
          />
          <Skeleton className="mx-auto h-4 w-40" />
          <Skeleton className="h-3 w-full" />
        </div>
      </div>
    );
  }

  if (meQuery.data?.requires_security_setup) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6">
        <div className="max-w-md rounded-2xl border bg-card p-6 text-center shadow-card">
          <h1 className="text-base font-bold text-foreground">نیازمند تکمیل تنظیمات امنیتی</h1>
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
            پیش از ورود به کنسول عملیات TazhadPAY باید تغییر رمز عبور و تایید دو مرحله‌ای را تکمیل
            کنید.
          </p>
          <Button className="mt-5" size="sm" asChild>
            <Link href="/first-setup">تکمیل امنیت حساب</Link>
          </Button>
        </div>
      </div>
    );
  }

  if (meQuery.data?.user.role === 'merchant') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6">
        <div className="max-w-md rounded-2xl border bg-card p-6 text-center shadow-card">
          <h1 className="text-lg font-bold text-foreground">دسترسی محدود به تیم عملیات سامانه</h1>
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
            حساب شما از نوع پذیرنده است و اجازه ورود به کنسول داخلی TazhadPAY را ندارد.
          </p>
          <div className="mt-5 flex justify-center gap-2">
            <Button size="sm" asChild>
              <Link href="/panel">رفتن به پنل پذیرنده</Link>
            </Button>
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
  const effectiveRole = resolveEffectiveRole(meQuery.data, merchantId);
  const unreadAlerts = alertsQuery.data?.unread_count ?? 0;

  const renderSidebarBody = (isMobile: boolean) => {
    const iconOnly = !isMobile && collapsed;
    return (
      <div className="flex h-full flex-col bg-card">
        <div
          className={cn(
            'flex h-[68px] shrink-0 items-center border-b border-border/75 px-5',
            iconOnly ? 'justify-center px-2' : 'justify-between',
          )}
        >
          <Link
            href="/dashboard"
            aria-label="صفحه اصلی کنسول عملیات TazhadPAY"
            className="flex items-center gap-2.5 overflow-hidden rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {iconOnly ? (
              <img
                src="/brand/tazhadpay-emblem.png"
                alt="نشان رسمی TazhadPAY"
                className="h-8 w-auto shrink-0 object-contain"
              />
            ) : (
              <div className="flex items-center gap-2.5">
                <div className="shrink-0 rounded-lg dark:bg-white/95 dark:px-2 dark:py-0.5">
                  <img
                    src="/brand/tazhadpay-logo.png"
                    alt="لوگوی رسمی TazhadPAY"
                    className="h-9 w-auto object-contain"
                  />
                </div>
                <span className="hidden xl:inline-flex items-center rounded-md border border-primary/20 bg-primary/8 px-1.5 py-0.5 text-[10px] font-bold text-primary">
                  عملیات
                </span>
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

        {/* Critical summary strip when sidebar is collapsed so alerts stay visible */}
        {iconOnly && (unmatchedCount > 0 || offlineDevices > 0 || unreadAlerts > 0) && (
          <div className="flex flex-col items-center gap-1.5 border-b border-border/70 py-2.5">
            {unmatchedCount > 0 && (
              <Link
                href="/unmatched"
                title={`صف مغایرت‌ها: ${toPersianDigits(unmatchedCount)} پیام`}
                className="flex h-7 min-w-7 items-center justify-center rounded-lg bg-warning/15 px-1.5 text-[10px] font-bold text-amber-700 tabular-nums dark:text-amber-300"
              >
                {toPersianDigits(unmatchedCount)}
              </Link>
            )}
            {offlineDevices > 0 && (
              <Link
                href="/devices"
                title={`${toPersianDigits(offlineDevices)} دستگاه آفلاین یا ناپایدار`}
                className="flex h-7 min-w-7 items-center justify-center rounded-lg bg-destructive/12 px-1.5 text-[10px] font-bold text-destructive tabular-nums"
              >
                {toPersianDigits(offlineDevices)}
              </Link>
            )}
          </div>
        )}

        <nav
          aria-label="ناوبری اصلی کنسول"
          className="no-scrollbar flex-1 space-y-5 overflow-y-auto px-3 py-4"
        >
          {NAV_GROUPS.map((group) => {
            const groupOpen = openNavGroups[group.title] ?? false;
            return (
              <div key={group.title} className="space-y-1">
                {!iconOnly && (
                  <button
                    type="button"
                    className="group flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-start text-[11px] font-bold tracking-wide text-muted-foreground/85 transition-colors hover:bg-muted/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    aria-expanded={groupOpen}
                    onClick={() =>
                      setOpenNavGroups((previous) => ({ ...previous, [group.title]: !groupOpen }))
                    }
                  >
                    <span>{group.title}</span>
                    <ChevronDown
                      className={cn(
                        'h-3.5 w-3.5 transition-transform duration-200',
                        !groupOpen && '-rotate-90',
                      )}
                      aria-hidden="true"
                    />
                  </button>
                )}
                {(iconOnly || groupOpen) &&
                  group.items.map((item) => {
                    const Icon = item.icon;
                    const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        title={iconOnly ? item.label : undefined}
                        aria-label={iconOnly ? item.label : undefined}
                        aria-current={active ? 'page' : undefined}
                        onClick={() => {
                          if (isMobile) setMobileOpen(false);
                        }}
                        className={cn(
                          'group relative flex min-h-[40px] items-center gap-3 rounded-xl px-3 py-2 text-[13px] font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                          iconOnly && 'justify-center px-2',
                          active
                            ? 'bg-primary/10 text-primary font-semibold shadow-[inset_0_0_0_1px_hsl(var(--primary)/0.22)]'
                            : 'text-muted-foreground hover:bg-muted/75 hover:text-foreground',
                        )}
                      >
                        <Icon
                          className={cn(
                            'h-4 w-4 shrink-0 transition-colors',
                            active
                              ? 'text-primary'
                              : 'text-muted-foreground group-hover:text-foreground',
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
                          <Badge
                            variant="destructive"
                            className="px-1.5 py-0 text-[10px] tabular-nums"
                          >
                            {toPersianDigits(offlineDevices)}
                          </Badge>
                        )}
                        {iconOnly && item.badgeKey === 'unmatched' && unmatchedCount > 0 && (
                          <span
                            className="absolute end-1.5 top-1.5 h-2 w-2 rounded-full bg-amber-500 ring-2 ring-card"
                            aria-hidden="true"
                          />
                        )}
                        {iconOnly && item.badgeKey === 'devices' && offlineDevices > 0 && (
                          <span
                            className="absolute end-1.5 top-1.5 h-2 w-2 rounded-full bg-destructive ring-2 ring-card"
                            aria-hidden="true"
                          />
                        )}
                      </Link>
                    );
                  })}
              </div>
            );
          })}
        </nav>

        <div className="space-y-2 border-t border-border/75 p-3">
          {!iconOnly && (
            <div className="flex items-center gap-2.5 rounded-xl border border-border/70 bg-muted/40 px-2.5 py-2 text-xs">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/12 text-primary">
                <User className="h-4 w-4" aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1.5">
                  <p
                    dir="ltr"
                    className="truncate font-mono text-[11px] font-medium text-foreground"
                  >
                    {meQuery.data?.user.email ?? '...'}
                  </p>
                  {meQuery.data?.user.totp_enabled && (
                    <ShieldCheck
                      className="h-3.5 w-3.5 shrink-0 text-primary"
                      aria-label="تایید دو مرحله‌ای فعال"
                    />
                  )}
                </div>
                {effectiveRole && (
                  <p className="mt-0.5 text-[10px] font-medium text-muted-foreground">
                    {ROLE_LABELS_FA[effectiveRole]}
                  </p>
                )}
              </div>
            </div>
          )}
          <Button
            variant="outline"
            size="sm"
            aria-label="خروج از حساب کاربری"
            title={iconOnly ? 'خروج از حساب' : undefined}
            className={cn(
              'w-full justify-start text-xs text-muted-foreground hover:border-destructive/35 hover:bg-destructive/5 hover:text-destructive',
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
      {/* Desktop Collapsible Sidebar */}
      <aside
        className={cn(
          'hidden shrink-0 border-e border-border/80 bg-card transition-[width] duration-200 lg:flex lg:flex-col',
          collapsed ? 'w-[72px]' : 'w-[264px]',
        )}
      >
        {renderSidebarBody(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="منوی کنسول عملیات"
        >
          <div className="w-[276px] max-w-[85vw] border-e border-border bg-card shadow-elevated">
            {renderSidebarBody(true)}
          </div>
          <div
            role="presentation"
            className="flex-1 bg-slate-950/55 backdrop-blur-[2px]"
            onClick={() => setMobileOpen(false)}
          />
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Topbar (Desktop & Responsive Mobile) */}
        <header className="sticky top-0 z-30 flex h-[68px] items-center justify-between gap-2 border-b border-border/80 bg-card/95 px-4 backdrop-blur-md sm:gap-3 sm:px-6 lg:px-7">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <Button
              ref={mobileMenuBtnRef}
              type="button"
              variant="ghost"
              size="icon"
              className="shrink-0 lg:hidden"
              aria-label="باز کردن منوی ناوبری"
              aria-expanded={mobileOpen}
              onClick={() => setMobileOpen(true)}
            >
              <Menu className="h-4 w-4" />
            </Button>

            <Link href="/dashboard" className="shrink-0 lg:hidden" aria-label="TazhadPAY">
              <img
                src="/brand/tazhadpay-emblem.png"
                alt="نشان رسمی TazhadPAY"
                className="h-6 w-auto object-contain"
              />
            </Link>

            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="hidden h-9 w-9 shrink-0 text-muted-foreground hover:text-foreground lg:inline-flex"
              aria-label={collapsed ? 'گشودن منوی کناری' : 'جمع کردن منوی کناری'}
              onClick={toggleCollapsed}
            >
              {collapsed ? (
                <ChevronsLeft className="h-4 w-4" />
              ) : (
                <ChevronsRight className="h-4 w-4" />
              )}
            </Button>

            {/* Mobile Current Title */}
            <span
              title={title}
              className="min-w-0 truncate text-sm font-bold text-foreground sm:hidden"
            >
              {title}
            </span>

            {/* Tablet/Desktop Breadcrumbs */}
            <nav
              aria-label="مسیر صفحه"
              className="hidden min-w-0 items-center gap-1.5 text-xs text-muted-foreground sm:flex"
            >
              {breadcrumbs.map((bc, idx) => (
                <React.Fragment key={`${bc.href}-${idx}`}>
                  {idx > 0 && (
                    <ChevronLeft className="h-3.5 w-3.5 shrink-0 opacity-60" aria-hidden="true" />
                  )}
                  {idx === breadcrumbs.length - 1 ? (
                    <span title={bc.label} className="truncate font-semibold text-foreground">
                      {bc.label}
                    </span>
                  ) : (
                    <Link
                      href={bc.href}
                      className="truncate transition-colors hover:text-foreground"
                    >
                      {bc.label}
                    </Link>
                  )}
                </React.Fragment>
              ))}
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {/* Merchant Scope Selector */}
            {memberships.length > 0 && (
              <div className="hidden w-40 sm:block md:w-48">
                <Select
                  aria-label="فیلتر محدوده فروشنده"
                  value={merchantId}
                  disabled={meQuery.data?.tenancy_mode === 'single' && memberships.length === 1}
                  onChange={(e) => setMerchantId(e.target.value)}
                  className="h-9 rounded-lg text-xs"
                >
                  {meQuery.data?.tenancy_mode !== 'single' && (
                    <option value="">همه فروشندگان ({toPersianDigits(memberships.length)})</option>
                  )}
                  {memberships.map((m) => (
                    <option key={m.merchantId} value={m.merchantId}>
                      {m.merchantName}
                    </option>
                  ))}
                </Select>
              </div>
            )}

            {/* Command Palette Trigger */}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setPaletteOpen(true)}
              aria-label="جستجو و دستورات سریع"
              title="جستجو و دستورات سریع (Ctrl+K)"
              className="h-9 gap-2 border-border/80 bg-muted/40 px-2.5 text-xs text-muted-foreground hover:bg-muted/80"
            >
              <Search className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden md:inline">جستجو و دستورات...</span>
              <kbd
                dir="ltr"
                className="hidden rounded border border-border/80 bg-background px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground xl:inline"
              >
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
                className="relative h-9 w-9 rounded-xl border border-transparent hover:border-border/70"
              >
                <Bell className="h-4 w-4" aria-hidden="true" />
                {unreadAlerts > 0 && (
                  <span className="absolute -end-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold text-destructive-foreground shadow-sm tabular-nums">
                    {toPersianDigits(unreadAlerts)}
                  </span>
                )}
              </Button>

              {alertsOpen && (
                <div className="absolute end-0 top-11 z-50 w-[min(92vw,360px)] rounded-2xl border border-border/90 bg-popover p-3.5 text-popover-foreground shadow-elevated">
                  <div className="mb-2.5 flex items-center justify-between border-b border-border/70 pb-2.5">
                    <span className="text-xs font-bold text-foreground">مرکز هشدارهای عملیاتی</span>
                    {unreadAlerts > 0 && (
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
                    <div className="py-8 text-center">
                      <Bell
                        className="mx-auto mb-2 h-6 w-6 text-muted-foreground/50"
                        aria-hidden="true"
                      />
                      <p className="text-xs text-muted-foreground">هشدار فعالی ثبت نشده است.</p>
                    </div>
                  ) : (
                    <div className="no-scrollbar max-h-80 space-y-2 overflow-y-auto">
                      {(alertsQuery.data?.items ?? []).map((al) => (
                        <div
                          key={al.id}
                          className={cn(
                            'rounded-xl border p-3 text-xs transition-colors',
                            !al.read_at
                              ? 'border-primary/30 bg-primary/5'
                              : 'border-border/70 bg-background/60',
                          )}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              <Badge
                                dot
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
                            <span className="shrink-0 text-[10px] text-muted-foreground tabular-nums">
                              {formatRelativeTimeFa(al.created_at)}
                            </span>
                          </div>
                          <p className="mt-1.5 leading-relaxed text-muted-foreground">
                            {al.message}
                          </p>
                          {!al.read_at && (
                            <div className="mt-2 flex justify-end">
                              <button
                                type="button"
                                onClick={() => markAlertReadMutation.mutate(al.id)}
                                className="text-[11px] font-semibold text-primary hover:underline"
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

            {/* Theme Switcher */}
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={toggleTheme}
              aria-label={resolvedTheme === 'dark' ? 'تغییر به تم روشن' : 'تغییر به تم تیره'}
              title={resolvedTheme === 'dark' ? 'تم روشن' : 'تم تیره'}
              className="hidden h-9 w-9 rounded-xl border border-transparent hover:border-border/70 sm:inline-flex"
            >
              {resolvedTheme === 'dark' ? (
                <Sun className="h-4 w-4 text-amber-400" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4" aria-hidden="true" />
              )}
            </Button>

            {/* Account Menu */}
            <div ref={accountRef} className="relative">
              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-label="منوی حساب کاربری"
                aria-expanded={accountOpen}
                onClick={() => setAccountOpen((prev) => !prev)}
                className="h-9 gap-1.5 rounded-xl px-2"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-md bg-brand-navy text-white">
                  <User className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <ChevronDown
                  className="hidden h-3.5 w-3.5 text-muted-foreground sm:inline"
                  aria-hidden="true"
                />
              </Button>

              {accountOpen && (
                <div className="absolute end-0 top-11 z-50 w-64 rounded-2xl border border-border/90 bg-popover p-2.5 text-xs text-popover-foreground shadow-elevated">
                  <div className="border-b border-border/70 px-2 pb-2.5 pt-1">
                    <p
                      dir="ltr"
                      className="truncate font-mono text-xs font-semibold text-foreground"
                    >
                      {meQuery.data?.user.email ?? '—'}
                    </p>
                    <div className="mt-1.5 flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                        <UserCheck className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                        <span>{effectiveRole ? ROLE_LABELS_FA[effectiveRole] : 'اپراتور'}</span>
                      </span>
                      <Badge
                        variant={meQuery.data?.user.totp_enabled ? 'success' : 'warning'}
                        className="text-[10px]"
                      >
                        {meQuery.data?.user.totp_enabled ? 'TOTP فعال' : 'بدون TOTP'}
                      </Badge>
                    </div>
                  </div>
                  <div className="space-y-1 pt-2">
                    <button
                      type="button"
                      onClick={toggleTheme}
                      className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-start font-medium text-foreground transition-colors hover:bg-muted/70 sm:hidden"
                    >
                      {resolvedTheme === 'dark' ? (
                        <Sun className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                      ) : (
                        <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>
                        {resolvedTheme === 'dark' ? 'تغییر به تم روشن' : 'تغییر به تم تیره'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleLogout()}
                      className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-start font-medium text-destructive transition-colors hover:bg-destructive/10"
                    >
                      <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>خروج از کنسول</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Mobile Merchant Scope Strip */}
        {memberships.length > 0 && (
          <div className="border-b border-border/60 bg-card/60 px-3 py-2 sm:hidden">
            <Select
              aria-label="فیلتر محدوده فروشنده"
              value={merchantId}
              disabled={meQuery.data?.tenancy_mode === 'single' && memberships.length === 1}
              onChange={(e) => setMerchantId(e.target.value)}
              className="h-9 text-xs"
            >
              {meQuery.data?.tenancy_mode !== 'single' && (
                <option value="">همه فروشندگان ({toPersianDigits(memberships.length)})</option>
              )}
              {memberships.map((m) => (
                <option key={m.merchantId} value={m.merchantId}>
                  {m.merchantName}
                </option>
              ))}
            </Select>
          </div>
        )}

        <main
          id="main-content"
          tabIndex={-1}
          className="mx-auto w-full min-w-0 max-w-[1360px] flex-1 p-4 md:p-6 lg:px-7 focus:outline-none"
        >
          <div className="mb-6 flex flex-wrap items-start justify-between gap-4 border-b border-border/70 pb-5">
            <div className="min-w-0">
              <h1 className="text-lg font-extrabold tracking-tight text-foreground md:text-[22px]">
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
