'use client';

import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowUpLeft,
  CheckCircle2,
  Clock,
  Layers,
  Percent,
  Smartphone,
  TrendingUp,
} from 'lucide-react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import * as React from 'react';
import { MerchantShell } from '@/components/merchant-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { StatCard, type StatTone } from '@/components/ui/stat-card';
import { merchantBffFetch } from '@/lib/api-client';
import { formatRelativeTimeFa, formatTomanParts, toPersianDigits } from '@/lib/format';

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

interface PortalSummaryResponse {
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
  revenue_series_30d: Array<{ date_iso: string; paid_total_rial: number; paid_count: number }>;
  unmatched_series_14d: Array<{ date_iso: string; unmatched_count: number }>;
  recent_activity: Array<{
    kind: 'paid' | 'unmatched';
    id: string;
    title: string;
    amount_rial: number | null;
    at: string;
  }>;
  plan?: {
    display_name_fa: string;
    fee_percent: string;
    auto_confirm_limit_rial: number | null;
  } | null;
  effective_auto_confirm_limit_rial?: number | null;
}

export default function MerchantDashboardPage() {
  const summaryQuery = useQuery({
    queryKey: ['merchant-portal', 'summary'],
    queryFn: () => merchantBffFetch<PortalSummaryResponse>('summary'),
    refetchInterval: 30_000,
  });

  const s = summaryQuery.data;
  const todayToman = s ? formatTomanParts(s.today_paid_total_rial) : null;
  const paidToman = s ? formatTomanParts(s.paid_total_rial) : null;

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
      href: '/panel/orders?status=paid',
      title: 'فروش امروز',
      value: todayToman ? todayToman.tomanNumber : null,
      unit: 'تومان',
      remainderBadge: todayToman?.remainderText,
      sub: s ? `${toPersianDigits(s.today_paid_count)} پرداخت تاییدشده امروز` : '',
      icon: TrendingUp,
      tone: 'emerald',
    },
    {
      href: '/panel/orders?status=paid',
      title: 'مجموع پرداخت‌های موفق',
      value: paidToman ? paidToman.tomanNumber : null,
      unit: 'تومان',
      remainderBadge: paidToman?.remainderText,
      sub: s
        ? `${toPersianDigits(s.paid_count)} سفارش · نرخ تطبیق ${toPersianDigits(s.match_rate_pct)}٪`
        : '',
      icon: CheckCircle2,
      tone: 'emerald',
    },
    {
      href: '/panel/unmatched',
      title: 'در انتظار بررسی / مغایرت',
      value: s ? toPersianDigits(s.pending_count + s.unmatched_count) : null,
      unit: 'مورد',
      sub: s
        ? `${toPersianDigits(s.pending_count)} در انتظار · ${toPersianDigits(s.unmatched_count)} مغایرت`
        : '',
      icon: Clock,
      tone: s && s.unmatched_count > 0 ? 'amber' : 'slate',
    },
    {
      href: '/panel/devices',
      title: 'دستگاه‌های رله آنلاین',
      value: s
        ? `${toPersianDigits(s.online_devices_count)} / ${toPersianDigits(s.total_devices_count)}`
        : null,
      unit: 'دستگاه',
      sub: s ? `وب‌هوک ناموفق: ${toPersianDigits(s.failed_webhooks_count)}` : '',
      icon: Smartphone,
      tone: s && s.failed_webhooks_count > 0 ? 'rose' : 'sky',
    },
  ];

  const effectiveLimit =
    s?.effective_auto_confirm_limit_rial !== null &&
    s?.effective_auto_confirm_limit_rial !== undefined
      ? formatTomanParts(s.effective_auto_confirm_limit_rial)
      : null;

  return (
    <MerchantShell
      title="داشبورد پذیرنده"
      subtitle="نمای کلی فروش، وضعیت دستگاه‌های رله پیامک و سلامت وب‌هوک‌ها"
      actions={
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href="/panel/brand">شخصی‌سازی برند</Link>
          </Button>
          <Button asChild size="sm">
            <Link href="/panel/download">دانلود اپ اندروید</Link>
          </Button>
        </div>
      }
    >
      {s?.plan && (
        <Card className="mb-6 border-primary/25 bg-gradient-to-l from-primary/8 via-primary/3 to-card">
          <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4 text-xs">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/15 text-primary">
                <Layers className="h-4 w-4" aria-hidden="true" />
              </div>
              <span>
                پلن فعال: <strong className="text-foreground">{s.plan.display_name_fa}</strong>
              </span>
              <Badge variant="outline" className="gap-1">
                <Percent className="h-3 w-3" aria-hidden="true" />
                <span>کارمزد گزارشی: {toPersianDigits(s.plan.fee_percent)}٪</span>
              </Badge>
            </div>
            <div className="rounded-lg border border-border/70 bg-card/80 px-3 py-1.5 text-muted-foreground tabular-nums">
              سقف تایید خودکار:{' '}
              <strong className="text-foreground">
                {effectiveLimit ? `${effectiveLimit.tomanNumber} تومان` : 'نامحدود'}
              </strong>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {kpis.map((item) => (
          <StatCard
            key={item.title}
            href={item.href}
            title={item.title}
            value={item.value}
            unit={item.unit}
            remainderBadge={item.remainderBadge}
            sub={item.sub}
            icon={item.icon}
            tone={item.tone}
            loading={summaryQuery.isLoading}
          />
        ))}
      </div>

      {s && (
        <DashboardCharts
          revenueSeries30d={s.revenue_series_30d}
          unmatchedSeries14d={s.unmatched_series_14d}
        />
      )}

      <Card className="mt-6">
        <CardHeader className="flex flex-row items-center justify-between pb-3">
          <div>
            <CardTitle>رخدادهای اخیر</CardTitle>
            <CardDescription className="mt-0.5">آخرین تراکنش‌ها و پیام‌های دریافتی فروشگاه</CardDescription>
          </div>
          <Button asChild variant="ghost" size="sm">
            <Link href="/panel/orders" className="text-primary">
              <span>مشاهده همه سفارش‌ها</span>
              <ArrowUpLeft className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </Button>
        </CardHeader>
        <CardContent>
          {summaryQuery.isLoading ? (
            <Skeleton className="h-32 w-full rounded-xl" />
          ) : !s || s.recent_activity.length === 0 ? (
            <EmptyState
              icon={AlertTriangle}
              title="هنوز تراکنشی ثبت نشده است"
              description="با ایجاد اولین لینک پرداخت از طریق API، رویدادهای لحظه‌ای اینجا نمایش داده می‌شوند."
            />
          ) : (
            <div className="divide-y divide-border/60 rounded-xl border border-border/70">
              {s.recent_activity.map((act) => {
                const toman = act.amount_rial !== null ? formatTomanParts(act.amount_rial) : null;
                return (
                  <div
                    key={`${act.kind}-${act.id}`}
                    className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs"
                  >
                    <div className="flex items-center gap-2.5">
                      <Badge dot variant={act.kind === 'paid' ? 'success' : 'warning'}>
                        {act.kind === 'paid' ? 'پرداخت' : 'مغایرت'}
                      </Badge>
                      <span dir="ltr" className="font-mono font-medium text-foreground">
                        {act.title}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 tabular-nums">
                      {toman && (
                        <span className="font-semibold text-foreground">
                          {toman.tomanNumber} تومان
                        </span>
                      )}
                      <span className="text-muted-foreground">{formatRelativeTimeFa(act.at)}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </MerchantShell>
  );
}
