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
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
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
      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Skeleton className="h-80 w-full rounded-xl lg:col-span-2" />
        <Skeleton className="h-80 w-full rounded-xl" />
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
  const todayToman = s ? formatTomanParts(s.today_paid_total_rial) : null;
  const totalToman = s ? formatTomanParts(s.paid_total_rial) : null;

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
      tone: 'emerald',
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
      title: 'سلامت دستگاه‌ها و وب‌هوک',
      value: s
        ? `${toPersianDigits(s.online_devices_count)} / ${toPersianDigits(s.total_devices_count)}`
        : null,
      unit: 'آنلاین',
      sub: s ? `${toPersianDigits(s.failed_webhooks_count)} وب‌هوک ناموفق` : '',
      icon: Smartphone,
      tone: s && s.failed_webhooks_count > 0 ? 'rose' : 'emerald',
    },
  ];

  const created = s?.payment_links_created ?? 0;
  const viewed = s?.payment_links_viewed ?? 0;
  const paid = s?.payment_links_paid ?? 0;
  const viewPct = created > 0 ? Math.round((viewed / created) * 100) : 0;
  const paidPct = created > 0 ? Math.round((paid / created) * 100) : 0;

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

      {/* Payment Links Funnel KPIs */}
      <Card className="mt-6">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
          <div>
            <CardTitle className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Link2 className="h-4 w-4" aria-hidden="true" />
              </span>
              <span>قیف تبدیل لینک‌های پرداخت</span>
            </CardTitle>
            <CardDescription className="mt-1">
              نرخ تبدیل از ایجاد لینک توسط ربات/سایت تا مشاهده صفحه پرداخت و واریز موفق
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
                step: '1',
                label: 'لینک‌های ایجادشده',
                count: created,
                pct: 100,
                sub: 'کل لینک‌های صادرشده',
                barClass: 'bg-slate-500 dark:bg-slate-400',
              },
              {
                step: '2',
                label: 'مشاهده‌شده در چک‌اوت',
                count: viewed,
                pct: viewPct,
                sub: `${toPersianDigits(viewPct)}٪ نرخ بازکردن لینک`,
                barClass: 'bg-sky-500',
              },
              {
                step: '3',
                label: 'پرداخت‌شده (تایید خودکار)',
                count: paid,
                pct: paidPct,
                sub: `${toPersianDigits(paidPct)}٪ نرخ تکمیل پرداخت`,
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
                    گام {toPersianDigits(item.step)} · {toPersianDigits(item.pct)}٪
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

      {s ? (
        <DashboardCharts
          revenueSeries30d={s.revenue_series_30d}
          unmatchedSeries14d={s.unmatched_series_14d}
        />
      ) : (
        <div className="mt-6 grid gap-6 lg:grid-cols-3">
          <Skeleton className="h-80 w-full rounded-xl lg:col-span-2" />
          <Skeleton className="h-80 w-full rounded-xl" />
        </div>
      )}

      {/* Live Recent Activity Feed */}
      <Card className="mt-6">
        <CardHeader className="flex flex-row items-center justify-between pb-3">
          <div>
            <CardTitle>رویدادهای اخیر درگاه</CardTitle>
            <CardDescription className="mt-0.5">
              آخرین پرداخت‌های تاییدشده و پیامک‌های نیازمند بررسی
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
              description="با ایجاد اولین سفارش یا دریافت پیامک بانکی، گزارش لحظه‌ای اینجا نمایش داده می‌شود."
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
                        {act.kind === 'paid' ? 'پرداخت تاییدشد' : 'پیام مغایر'}
                      </Badge>
                      <span dir="ltr" className="truncate font-mono text-xs font-medium text-foreground">
                        {act.title}
                      </span>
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
    </AdminShell>
  );
}
