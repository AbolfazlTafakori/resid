'use client';

import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowUpLeft,
  CheckCircle2,
  Clock,
  Link2,
  Percent,
  Smartphone,
  TrendingUp,
} from 'lucide-react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import * as React from 'react';
import { AdminShell } from '@/components/admin-shell';
import { useMerchantScope } from '@/components/merchant-scope';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { bffFetch } from '@/lib/api-client';
import {
  formatRelativeTimeFa,
  formatRial,
  formatToman,
  toPersianDigits,
} from '@/lib/format';

const DashboardCharts = dynamic(
  () => import('@/components/dashboard-charts').then((m) => m.DashboardCharts),
  {
    ssr: false,
    loading: () => (
      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Skeleton className="h-80 w-full lg:col-span-2" />
        <Skeleton className="h-80 w-full" />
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

  const s = summaryQuery.data;

  const kpis = [
    {
      href: '/orders?status=paid',
      title: 'فروش امروز',
      value: s ? formatToman(s.today_paid_total_rial) : null,
      sub: s ? `${toPersianDigits(s.today_paid_count)} پرداخت تاییدشده امروز` : '',
      icon: TrendingUp,
      tone: 'text-emerald-700 dark:text-emerald-400',
    },
    {
      href: '/orders?status=paid',
      title: 'مجموع پرداخت‌های موفق',
      value: s ? formatToman(s.paid_total_rial) : null,
      sub: s ? `${formatRial(s.paid_total_rial)} (${toPersianDigits(s.paid_count)} سفارش)` : '',
      icon: CheckCircle2,
      tone: 'text-emerald-700 dark:text-emerald-400',
    },
    {
      href: '/inbound?match_status=matched',
      title: 'نرخ تطبیق خودکار',
      value: s ? `${toPersianDigits(s.match_rate_pct)}٪` : null,
      sub: 'نسبت سفارش‌های پرداخت‌شده به کل نهایی‌شده',
      icon: Percent,
      tone: 'text-sky-700 dark:text-sky-400',
    },
    {
      href: '/orders?status=pending',
      title: 'سفارش‌های در انتظار',
      value: s ? toPersianDigits(s.pending_count) : null,
      sub: 'مبالغ یکتای رزروشده فعال',
      icon: Clock,
      tone: 'text-foreground',
    },
    {
      href: '/unmatched',
      title: 'صف مغایرت‌ها',
      value: s ? toPersianDigits(s.unmatched_count) : null,
      sub: 'پیامک‌های نیازمند بررسی اپراتور',
      icon: AlertTriangle,
      tone: s && s.unmatched_count > 0 ? 'text-amber-700 dark:text-amber-400' : 'text-muted-foreground',
    },
    {
      href: '/devices',
      title: 'سلامت دستگاه‌ها و وب‌هوک',
      value: s
        ? `${toPersianDigits(s.online_devices_count)} / ${toPersianDigits(s.total_devices_count)}`
        : null,
      sub: s ? `${toPersianDigits(s.failed_webhooks_count)} وب‌هوک ناموفق` : '',
      icon: Smartphone,
      tone:
        s && s.failed_webhooks_count > 0
          ? 'text-red-700 dark:text-red-400'
          : 'text-emerald-700 dark:text-emerald-400',
    },
  ];

  return (
    <AdminShell
      title="داشبورد وضعیت درگاه"
      subtitle="نمای لحظه‌ای تراکنش‌ها، سلامت گوشی‌های رله و صف مغایرت‌ها"
      actions={
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" asChild>
            <Link href="/orders">مشاهده سفارش‌ها</Link>
          </Button>
          <Button size="sm" asChild>
            <Link href="/unmatched">بررسی صف مغایرت‌ها</Link>
          </Button>
        </div>
      }
    >
      {/* 6 Linked KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Link
              key={kpi.title}
              href={kpi.href}
              className="group block rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Card className="h-full transition-all hover:border-primary/50 hover:shadow-md">
                <CardHeader className="flex flex-row items-center justify-between pb-2">
                  <CardTitle className="text-xs font-medium text-muted-foreground">
                    {kpi.title}
                  </CardTitle>
                  <div className="flex items-center gap-1 text-muted-foreground group-hover:text-emerald-700 dark:group-hover:text-emerald-400">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    <ArrowUpLeft className="h-3.5 w-3.5 opacity-0 transition-opacity group-hover:opacity-100" aria-hidden="true" />
                  </div>
                </CardHeader>
                <CardContent>
                  {kpi.value !== null ? (
                    <div className={`text-2xl font-bold tabular-nums ${kpi.tone}`}>{kpi.value}</div>
                  ) : (
                    <Skeleton className="h-8 w-36" />
                  )}
                  <div className="mt-1.5 text-xs text-muted-foreground tabular-nums">
                    {kpi.sub || <Skeleton className="mt-1 h-3 w-44" />}
                  </div>
                </CardContent>
              </Card>
            </Link>
          );
        })}
      </div>

      {/* Payment Links Funnel KPIs */}
      <Card className="mt-6">
        <CardHeader className="flex flex-row items-center justify-between pb-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Link2 className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>قیف تبدیل لینک‌های پرداخت</span>
            </CardTitle>
            <p className="mt-0.5 text-xs text-muted-foreground">
              نرخ تبدیل از ایجاد لینک توسط ربات/سایت تا مشاهده صفحه پرداخت و واریز موفق
            </p>
          </div>
          <Link href="/payment-links" className="text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-400">
            مدیریت لینک‌ها
          </Link>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 sm:grid-cols-3">
            {(() => {
              const created = s?.payment_links_created ?? 0;
              const viewed = s?.payment_links_viewed ?? 0;
              const paid = s?.payment_links_paid ?? 0;
              const viewPct = created > 0 ? Math.round((viewed / created) * 100) : 0;
              const paidPct = created > 0 ? Math.round((paid / created) * 100) : 0;
              return [
                { label: 'لینک‌های ایجادشده', count: created, pct: 100, sub: 'کل لینک‌های صادرشده' },
                { label: 'مشاهده‌شده در چک‌اوت', count: viewed, pct: viewPct, sub: `${toPersianDigits(viewPct)}٪ نرخ بازکردن لینک` },
                { label: 'پرداخت‌شده (تایید خودکار)', count: paid, pct: paidPct, sub: `${toPersianDigits(paidPct)}٪ نرخ تکمیل پرداخت` },
              ].map((step) => (
                <div key={step.label} className="rounded-lg border bg-muted/30 p-3.5">
                  <div className="text-xs text-muted-foreground">{step.label}</div>
                  <div className="mt-1 text-2xl font-bold tabular-nums text-foreground">
                    {s ? toPersianDigits(step.count) : '—'}
                  </div>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                    <div className="h-full bg-primary transition-all" style={{ width: `${Math.min(100, step.pct)}%` }} />
                  </div>
                  <div className="mt-1.5 text-[11px] text-muted-foreground tabular-nums">{step.sub}</div>
                </div>
              ));
            })()}
          </div>
        </CardContent>
      </Card>

      {s ? (
        <DashboardCharts
          revenueSeries30d={s.revenue_series_30d}
          unmatchedSeries14d={s.unmatched_series_14d}
        />
      ) : (
        <div className="mt-6 grid gap-6 lg:grid-cols-3">
          <Skeleton className="h-80 w-full lg:col-span-2" />
          <Skeleton className="h-80 w-full" />
        </div>
      )}

      {/* Live Recent Activity Feed */}
      <Card className="mt-6">
        <CardHeader className="flex flex-row items-center justify-between pb-3">
          <div>
            <CardTitle>رویدادهای اخیر درگاه</CardTitle>
            <p className="mt-0.5 text-xs text-muted-foreground">آخرین پرداخت‌های تاییدشده و پیامک‌های نیازمند بررسی</p>
          </div>
          <Link href="/orders" className="text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-400">
            همه سفارش‌ها
          </Link>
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
              description="با ایجاد اولین سفارش یا دریافت پیامک بانکی، گزارش لحظه‌ای اینجا نمایش داده می‌شود."
            />
          ) : (
            <div className="divide-y">
              {(s?.recent_activity ?? []).map((act, i) => (
                <Link
                  key={`${act.kind}-${act.id}-${act.at}-${i}`}
                  href={act.kind === 'paid' ? `/orders/${act.id}` : '/unmatched'}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 transition-colors hover:bg-muted/40 rounded-md px-2 -mx-2"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Badge variant={act.kind === 'paid' ? 'success' : 'warning'}>
                      {act.kind === 'paid' ? 'پرداخت تاییدشد' : 'پیام مغایر'}
                    </Badge>
                    <span dir="ltr" className="truncate font-mono text-xs font-medium text-foreground">
                      {act.title}
                    </span>
                  </div>
                  <div className="flex items-center gap-4 text-xs">
                    <span className="font-semibold tabular-nums">
                      {act.amount_rial ? formatToman(act.amount_rial) : 'مبلغ نامشخص'}
                    </span>
                    <span className="text-muted-foreground tabular-nums">
                      {formatRelativeTimeFa(act.at)}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </AdminShell>
  );
}
