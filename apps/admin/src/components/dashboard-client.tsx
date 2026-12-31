'use client';

import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  AlertTriangle,
  ArrowUpLeft,
  Bell,
  CheckCircle2,
  Clock,
  Link2,
  Percent,
  Receipt,
  RefreshCw,
  ShoppingBag,
  Smartphone,
  Store,
  TrendingUp,
  Webhook,
} from 'lucide-react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import * as React from 'react';
import { AdminShell } from '@/components/admin-shell';
import { useMerchantScope } from '@/components/merchant-scope';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { QueryErrorBanner } from '@/components/ui/query-state';
import { Skeleton } from '@/components/ui/skeleton';
import { StatCard, type StatTone } from '@/components/ui/stat-card';
import { bffFetch } from '@/lib/api-client';
import {
  formatRelativeTimeFa,
  formatRial,
  formatTomanParts,
  toPersianDigits,
} from '@/lib/format';

const DashboardCharts = dynamic(
  () => import('@/components/dashboard-charts').then((m) => m.DashboardCharts),
  {
    ssr: false,
    loading: () => (
      <div className="grid gap-6 lg:grid-cols-3">
        <Skeleton className="h-80 w-full rounded-2xl lg:col-span-2" />
        <Skeleton className="h-80 w-full rounded-2xl" />
      </div>
    ),
  },
);

interface SummaryResponse {
  today_paid_total_rial: number;
  today_paid_count: number;
  paid_total_rial: number;
  paid_count: number;
  match_rate_pct: number;
  pending_count: number;
  unmatched_count: number;
  failed_webhooks_count: number;
  online_devices_count: number;
  total_devices_count: number;
  payment_links_created?: number;
  payment_links_viewed?: number;
  payment_links_paid?: number;
  revenue_series_30d: Array<{ date_iso: string; paid_total_rial: number; paid_count: number }>;
  unmatched_series_14d: Array<{ date_iso: string; unmatched_count: number }>;
  recent_activity: Array<{
    kind: 'paid' | 'unmatched';
    id: string;
    title: string;
    amount_rial: number | null;
    at: string;
  }>;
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

export function DashboardClient() {
  const { merchantId } = useMerchantScope();

  const summaryQuery = useQuery({
    queryKey: ['orders', 'summary', merchantId],
    queryFn: () => {
      const qs = merchantId ? `?merchant_id=${encodeURIComponent(merchantId)}` : '';
      return bffFetch<SummaryResponse>(`orders/summary${qs}`);
    },
    refetchInterval: 30_000,
  });

  const alertsQuery = useQuery({
    queryKey: ['admin-alerts-dashboard', merchantId],
    queryFn: () => {
      const qs = new URLSearchParams({ page: '1', limit: '5' });
      if (merchantId) qs.set('merchant_id', merchantId);
      return bffFetch<AlertsResponse>(`alerts?${qs.toString()}`);
    },
    refetchInterval: 30_000,
  });

  const s = summaryQuery.data;
  const todayToman = s ? formatTomanParts(s.today_paid_total_rial) : null;
  const totalToman = s ? formatTomanParts(s.paid_total_rial) : null;
  const offlineCount = s ? Math.max(0, s.total_devices_count - s.online_devices_count) : 0;

  const kpis: Array<{
    href: string;
    title: string;
    value: string | null;
    unit?: string;
    remainderBadge?: string | null;
    sub: string;
    icon: typeof TrendingUp;
    tone: StatTone;
  }> = [
    {
      href: '/orders?status=paid',
      title: 'فروش امروز',
      value: todayToman ? todayToman.tomanNumber : null,
      unit: 'تومان',
      remainderBadge: todayToman?.remainderText,
      sub: s ? `${toPersianDigits(s.today_paid_count)} پرداخت تاییدشده امروز` : '',
      icon: TrendingUp,
      tone: 'blue',
    },
    {
      href: '/orders?status=paid',
      title: 'مجموع پرداخت‌های موفق',
      value: totalToman ? totalToman.tomanNumber : null,
      unit: 'تومان',
      remainderBadge: totalToman?.remainderText,
      sub: s ? `${formatRial(s.paid_total_rial)} (${toPersianDigits(s.paid_count)} سفارش)` : '',
      icon: CheckCircle2,
      tone: 'emerald',
    },
    {
      href: '/inbound?match_status=matched',
      title: 'نرخ تطبیق خودکار',
      value: s ? `${toPersianDigits(s.match_rate_pct)}٪` : null,
      sub: 'نسبت سفارش‌های پرداخت‌شده به کل نهایی‌شده',
      icon: Percent,
      tone: 'sky',
    },
    {
      href: '/orders?status=pending',
      title: 'سفارش‌های در انتظار',
      value: s ? toPersianDigits(s.pending_count) : null,
      unit: 'سفارش',
      sub: 'مبالغ یکتای رزروشده فعال',
      icon: Clock,
      tone: 'slate',
    },
    {
      href: '/unmatched',
      title: 'صف مغایرت‌ها',
      value: s ? toPersianDigits(s.unmatched_count) : null,
      unit: 'پیام',
      sub: 'پیامک‌های نیازمند بررسی اپراتور',
      icon: AlertTriangle,
      tone: s && s.unmatched_count > 0 ? 'amber' : 'slate',
    },
    {
      href: '/devices',
      title: 'سلامت دستگاه‌ها و وب‌هوک‌ها',
      value: s
        ? `${toPersianDigits(s.online_devices_count)} / ${toPersianDigits(s.total_devices_count)}`
        : null,
      unit: 'آنلاین',
      sub: s ? `${toPersianDigits(s.failed_webhooks_count)} وب‌هوک ناموفق` : '',
      icon: Smartphone,
      tone: s && (s.failed_webhooks_count > 0 || offlineCount > 0) ? 'rose' : 'emerald',
    },
  ];

  const created = s?.payment_links_created ?? 0;
  const viewed = s?.payment_links_viewed ?? 0;
  const paid = s?.payment_links_paid ?? 0;
  const viewPct = created > 0 ? Math.round((viewed / created) * 100) : 0;
  const paidPct = created > 0 ? Math.round((paid / created) * 100) : 0;

  const quickActions = [
    { href: '/unmatched', label: 'بررسی صف مغایرت‌ها', icon: AlertTriangle, count: s?.unmatched_count },
    { href: '/orders?status=pending', label: 'مشاهده سفارش‌های در انتظار', icon: ShoppingBag, count: s?.pending_count },
    { href: '/devices', label: 'مشاهده دستگاه‌های آفلاین', icon: Smartphone, count: offlineCount },
    { href: '/webhooks?status=failed', label: 'مشاهده وب‌هوک‌های ناموفق', icon: Webhook, count: s?.failed_webhooks_count },
    { href: '/merchants', label: 'مدیریت فروشندگان', icon: Store },
    { href: '/settlement', label: 'مشاهده گزارش تسویه', icon: Receipt },
  ];

  const priorityAlerts = (alertsQuery.data?.items ?? []).filter(
    (a) => a.severity === 'critical' || a.severity === 'warning' || !a.read_at,
  );

  return (
    <AdminShell
      title="داشبورد عملیات پلتفرم"
      subtitle="پایش لحظه‌ای تراکنش‌ها، تبدیل لینک‌های پرداخت، سلامت دستگاه‌های رله و هشدارهای اولویت‌دار"
      actions={
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              void summaryQuery.refetch();
              void alertsQuery.refetch();
            }}
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>بروزرسانی</span>
          </Button>
          <Button size="sm" asChild>
            <Link href="/unmatched">بررسی صف مغایرت‌ها</Link>
          </Button>
        </div>
      }
    >
      <div className="min-w-0 space-y-6">
        {summaryQuery.isError && (
          <QueryErrorBanner
            error={summaryQuery.error}
            title="خطا در دریافت آمار کلی داشبورد"
            onRetry={() => void summaryQuery.refetch()}
          />
        )}

        {/* 1. 6 Operational KPIs */}
        <section aria-label="شاخص‌های کلیدی عملیات">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {kpis.map((kpi) => (
              <StatCard
                key={kpi.title}
                href={kpi.href}
                title={kpi.title}
                value={kpi.value}
                unit={kpi.unit}
                remainderBadge={kpi.remainderBadge}
                sub={kpi.sub}
                icon={kpi.icon}
                tone={kpi.tone}
                loading={summaryQuery.isLoading}
              />
            ))}
          </div>
        </section>

        {/* 2. Quick Operational Actions */}
        <Card className="min-w-0 rounded-2xl">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Activity className="h-4 w-4" aria-hidden="true" />
              </span>
              <span>اقدامات سریع عملیات</span>
            </CardTitle>
            <CardDescription>دسترسی مستقیم به صف‌های رسیدگی و بخش‌های عملیاتی پرتکرار</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {quickActions.map((act) => {
                const Icon = act.icon;
                return (
                  <Link
                    key={act.href}
                    href={act.href}
                    className="group flex min-h-[48px] items-center justify-between gap-3 rounded-xl border border-border/80 bg-muted/25 px-3.5 py-2.5 text-xs font-semibold text-foreground transition-all hover:border-primary/45 hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <Icon className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                      <span className="truncate">{act.label}</span>
                    </span>
                    <span className="flex items-center gap-2 shrink-0">
                      {typeof act.count === 'number' && s && (
                        <Badge
                          variant={act.count > 0 && act.href !== '/orders?status=pending' ? 'warning' : 'secondary'}
                          className="tabular-nums"
                        >
                          {toPersianDigits(act.count)}
                        </Badge>
                      )}
                      <ArrowUpLeft
                        className="h-3.5 w-3.5 text-muted-foreground transition-transform group-hover:-translate-x-0.5 group-hover:text-primary"
                        aria-hidden="true"
                      />
                    </span>
                  </Link>
                );
              })}
            </div>
          </CardContent>
        </Card>

        {/* 3. Payment Link Conversion Funnel */}
        <Card className="min-w-0 rounded-2xl">
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
            <div>
              <CardTitle className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Link2 className="h-4 w-4" aria-hidden="true" />
                </span>
                <span>قیف تبدیل لینک‌های پرداخت</span>
              </CardTitle>
              <CardDescription className="mt-1">
                روند تبدیل از صدور لینک توسط پذیرنده تا مشاهده صفحه پرداخت و تایید واریز
              </CardDescription>
            </div>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/payment-links" className="text-primary">
                <span>مدیریت لینک‌ها</span>
                <ArrowUpLeft className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            <div className="grid gap-3 sm:grid-cols-3">
              {[
                {
                  step: '۱',
                  label: 'لینک‌های ایجادشده',
                  count: created,
                  pct: created > 0 ? 100 : 0,
                  sub: 'کل لینک‌های صادرشده',
                  barClass: 'bg-brand-navy dark:bg-slate-400',
                },
                {
                  step: '۲',
                  label: 'مشاهده‌شده در صفحه پرداخت',
                  count: viewed,
                  pct: viewPct,
                  sub: `${toPersianDigits(viewPct)}٪ از لینک‌های صادرشده`,
                  barClass: 'bg-primary',
                },
                {
                  step: '۳',
                  label: 'پرداخت تاییدشده',
                  count: paid,
                  pct: paidPct,
                  sub: `${toPersianDigits(paidPct)}٪ از لینک‌های صادرشده`,
                  barClass: 'bg-emerald-500',
                },
              ].map((item) => (
                <div
                  key={item.label}
                  className="flex flex-col justify-between rounded-xl border border-border/75 bg-muted/30 p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-muted-foreground">{item.label}</span>
                    <Badge variant="outline" className="px-2 py-0 text-[10px] tabular-nums">
                      گام {item.step}
                    </Badge>
                  </div>
                  <div className="mt-2 text-2xl font-extrabold tracking-tight text-foreground tabular-nums">
                    {s ? toPersianDigits(item.count) : '—'}
                  </div>
                  <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${item.barClass}`}
                      style={{ width: `${Math.min(100, item.pct)}%` }}
                    />
                  </div>
                  <div className="mt-2 text-[11px] text-muted-foreground tabular-nums">{item.sub}</div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* 4 & 5. Revenue 30d & Unmatched 14d Charts */}
        <DashboardCharts
          revenueSeries30d={s?.revenue_series_30d ?? []}
          unmatchedSeries14d={s?.unmatched_series_14d ?? []}
          loading={summaryQuery.isLoading}
          error={summaryQuery.error}
          onRetry={() => void summaryQuery.refetch()}
        />

        {/* 6 & 7. Device & Webhook Health Summary + High-Priority Alerts */}
        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="min-w-0 rounded-2xl">
            <CardHeader className="flex flex-row items-center justify-between pb-3">
              <div>
                <CardTitle>خلاصه سلامت دستگاه‌ها و وب‌هوک‌ها</CardTitle>
                <CardDescription className="mt-0.5">
                  وضعیت لحظه‌ای رله اندروید و صف تحویل رویدادها
                </CardDescription>
              </div>
              <Button variant="ghost" size="sm" asChild>
                <Link href="/devices" className="text-primary">
                  <span>پایش دستگاه‌ها</span>
                  <ArrowUpLeft className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </Button>
            </CardHeader>
            <CardContent className="space-y-3">
              {summaryQuery.isLoading ? (
                <Skeleton className="h-28 w-full rounded-xl" />
              ) : (
                <>
                  <div className="grid grid-cols-3 gap-3">
                    <div className="rounded-xl border border-border/75 bg-muted/25 p-3.5 text-center">
                      <p className="text-[11px] text-muted-foreground">دستگاه‌های آنلاین</p>
                      <p className="mt-1 text-xl font-extrabold text-emerald-700 tabular-nums dark:text-emerald-400">
                        {s ? toPersianDigits(s.online_devices_count) : '—'}
                      </p>
                    </div>
                    <div className="rounded-xl border border-border/75 bg-muted/25 p-3.5 text-center">
                      <p className="text-[11px] text-muted-foreground">آفلاین / ناپایدار</p>
                      <p className="mt-1 text-xl font-extrabold text-foreground tabular-nums">
                        {s ? toPersianDigits(offlineCount) : '—'}
                      </p>
                    </div>
                    <div className="rounded-xl border border-border/75 bg-muted/25 p-3.5 text-center">
                      <p className="text-[11px] text-muted-foreground">وب‌هوک‌های ناموفق</p>
                      <p className="mt-1 text-xl font-extrabold text-destructive tabular-nums">
                        {s ? toPersianDigits(s.failed_webhooks_count) : '—'}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/70 bg-background/60 px-3.5 py-2.5 text-xs">
                    <span className="text-muted-foreground">
                      وضعیت کل زیرساخت رله از {s ? toPersianDigits(s.total_devices_count) : '—'} دستگاه ثبت‌شده
                    </span>
                    <div className="flex items-center gap-2">
                      <Link href="/webhooks?status=failed" className="font-semibold text-primary hover:underline">
                        بازبینی وب‌هوک‌های ناموفق
                      </Link>
                    </div>
                  </div>
                </>
              )}
            </CardContent>
          </Card>

          <Card className="min-w-0 rounded-2xl">
            <CardHeader className="flex flex-row items-center justify-between pb-3">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <span>هشدارهای با اولویت بالا</span>
                  {(alertsQuery.data?.unread_count ?? 0) > 0 && (
                    <Badge variant="destructive" className="tabular-nums">
                      {toPersianDigits(alertsQuery.data?.unread_count ?? 0)} خوانده‌نشده
                    </Badge>
                  )}
                </CardTitle>
                <CardDescription className="mt-0.5">
                  رخدادهای نیازمند واکنش سریع اپراتور
                </CardDescription>
              </div>
              <Bell className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
            </CardHeader>
            <CardContent>
              {alertsQuery.isLoading ? (
                <Skeleton className="h-28 w-full rounded-xl" />
              ) : alertsQuery.isError ? (
                <QueryErrorBanner error={alertsQuery.error} onRetry={() => void alertsQuery.refetch()} />
              ) : priorityAlerts.length === 0 ? (
                <EmptyState
                  icon={CheckCircle2}
                  title="هشدار فوری وجود ندارد"
                  description="تمام هشدارهای عملیاتی اخیر بررسی شده‌اند یا مورد بحرانی فعال نیست."
                />
              ) : (
                <div className="space-y-2">
                  {priorityAlerts.slice(0, 4).map((al) => (
                    <div
                      key={al.id}
                      className="flex flex-wrap items-start justify-between gap-2 rounded-xl border border-border/75 bg-muted/25 p-3 text-xs"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-2">
                          <Badge
                            dot
                            variant={
                              al.severity === 'critical'
                                ? 'destructive'
                                : al.severity === 'warning'
                                  ? 'warning'
                                  : 'info'
                            }
                          >
                            {al.severity === 'critical'
                              ? 'بحرانی'
                              : al.severity === 'warning'
                                ? 'هشدار'
                                : 'اطلاع'}
                          </Badge>
                          <span className="truncate font-semibold text-foreground">{al.title}</span>
                        </div>
                        <p className="line-clamp-2 leading-relaxed text-muted-foreground">{al.message}</p>
                      </div>
                      <span className="shrink-0 text-[11px] text-muted-foreground tabular-nums">
                        {formatRelativeTimeFa(al.created_at)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* 8. Live Recent Operational Activity */}
        <Card className="min-w-0 rounded-2xl">
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <div>
              <CardTitle>فعالیت‌های اخیر عملیات</CardTitle>
              <CardDescription className="mt-0.5">
                آخرین سفارش‌های تاییدشده و پیامک‌های در صف مغایرت
              </CardDescription>
            </div>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/orders" className="text-primary">
                <span>همه سفارش‌ها</span>
                <ArrowUpLeft className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            {summaryQuery.isLoading ? (
              <div className="space-y-3">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-12 w-full" />
                ))}
              </div>
            ) : (s?.recent_activity ?? []).length === 0 ? (
              <EmptyState
                icon={CheckCircle2}
                title="رویداد جدیدی ثبت نشده است"
                description="با ثبت سفارش یا دریافت پیام بانکی، گزارش لحظه‌ای اینجا نمایش داده می‌شود."
              />
            ) : (
              <div className="divide-y divide-border/60 rounded-xl border border-border/70">
                {(s?.recent_activity ?? []).map((act, i) => {
                  const toman = act.amount_rial ? formatTomanParts(act.amount_rial) : null;
                  return (
                    <Link
                      key={`${act.kind}-${act.id}-${act.at}-${i}`}
                      href={act.kind === 'paid' ? `/orders/${act.id}` : '/unmatched'}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-muted/40"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <Badge dot variant={act.kind === 'paid' ? 'success' : 'warning'}>
                          {act.kind === 'paid' ? 'پرداخت تاییدشده' : 'پیام مغایر'}
                        </Badge>
                        <bdi dir="ltr" className="truncate font-mono text-xs font-medium text-foreground">
                          {act.title}
                        </bdi>
                      </div>
                      <div className="flex items-center gap-4 text-xs">
                        <span className="font-semibold tabular-nums text-foreground">
                          {toman ? (
                            <>
                              {toman.tomanNumber} تومان{' '}
                              {toman.remainderText && (
                                <span className="text-[11px] font-normal text-muted-foreground">
                                  ({toman.remainderText})
                                </span>
                              )}
                            </>
                          ) : (
                            'مبلغ نامشخص'
                          )}
                        </span>
                        <span className="text-muted-foreground tabular-nums">
                          {formatRelativeTimeFa(act.at)}
                        </span>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </AdminShell>
  );
}
