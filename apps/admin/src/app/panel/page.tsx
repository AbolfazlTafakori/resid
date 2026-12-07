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
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { merchantBffFetch } from '@/lib/api-client';
import { formatRelativeTimeFa, formatRial, formatToman, toPersianDigits } from '@/lib/format';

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

  const kpis = [
    {
      href: '/panel/orders?status=paid',
      title: 'فروش امروز',
      value: s ? formatToman(s.today_paid_total_rial) : null,
      sub: s ? `${toPersianDigits(s.today_paid_count)} پرداخت تاییدشده امروز` : '',
      icon: TrendingUp,
      tone: 'text-emerald-700 dark:text-emerald-400',
    },
    {
      href: '/panel/orders?status=paid',
      title: 'مجموع پرداخت‌های موفق',
      value: s ? formatToman(s.paid_total_rial) : null,
      sub: s ? `${toPersianDigits(s.paid_count)} سفارش · نرخ تطبیق ${toPersianDigits(s.match_rate_pct)}٪` : '',
      icon: CheckCircle2,
      tone: 'text-primary',
    },
    {
      href: '/panel/unmatched',
      title: 'در انتظار بررسی / مغایرت',
      value: s ? toPersianDigits(s.pending_count + s.unmatched_count) : null,
      sub: s ? `${toPersianDigits(s.pending_count)} در انتظار · ${toPersianDigits(s.unmatched_count)} مغایرت` : '',
      icon: Clock,
      tone: 'text-amber-700 dark:text-amber-400',
    },
    {
      href: '/panel/devices',
      title: 'دستگاه‌های رله آنلاین',
      value: s ? `${toPersianDigits(s.online_devices_count)} از ${toPersianDigits(s.total_devices_count)}` : null,
      sub: s ? `وب‌هوک ناموفق: ${toPersianDigits(s.failed_webhooks_count)}` : '',
      icon: Smartphone,
      tone: 'text-sky-700 dark:text-sky-400',
    },
  ];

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
        <Card className="mb-6 border-primary/25 bg-primary/5">
          <CardContent className="flex flex-wrap items-center justify-between gap-3 py-4 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <Layers className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>پلن فعال: <strong>{s.plan.display_name_fa}</strong></span>
              <Badge variant="outline">
                <Percent className="h-3 w-3 ml-1" aria-hidden="true" />
                کارمزد گزارشی: {toPersianDigits(s.plan.fee_percent)}%
              </Badge>
            </div>
            <div className="text-muted-foreground tabular-nums">
              سقف تایید خودکار:{' '}
              <strong className="text-foreground">
                {s.effective_auto_confirm_limit_rial !== null &&
                s.effective_auto_confirm_limit_rial !== undefined
                  ? formatToman(s.effective_auto_confirm_limit_rial)
                  : 'نامحدود'}
              </strong>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {kpis.map((item) => (
          <Link key={item.title} href={item.href}>
            <Card className="h-full transition-shadow hover:shadow-md">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-xs font-medium text-muted-foreground">
                  {item.title}
                </CardTitle>
                <item.icon className={`h-4 w-4 ${item.tone}`} aria-hidden="true" />
              </CardHeader>
              <CardContent>
                {item.value === null ? (
                  <Skeleton className="h-7 w-28" />
                ) : (
                  <div className="text-xl font-bold tabular-nums">{item.value}</div>
                )}
                <p className="mt-1 text-xs text-muted-foreground">{item.sub}</p>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>

      {s && (
        <DashboardCharts
          revenueSeries30d={s.revenue_series_30d}
          unmatchedSeries14d={s.unmatched_series_14d}
        />
      )}

      <Card className="mt-6">
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-base">رخدادهای اخیر</CardTitle>
          <Button asChild variant="ghost" size="sm">
            <Link href="/panel/orders">
              <span>مشاهده همه سفارش‌ها</span>
              <ArrowUpLeft className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </Button>
        </CardHeader>
        <CardContent>
          {summaryQuery.isLoading ? (
            <Skeleton className="h-32 w-full" />
          ) : !s || s.recent_activity.length === 0 ? (
            <EmptyState
              icon={AlertTriangle}
              title="هنوز تراکنشی ثبت نشده است"
              description="با ایجاد اولین لینک پرداخت از طریق API، رویدادهای لحظه‌ای اینجا نمایش داده می‌شوند."
            />
          ) : (
            <div className="divide-y">
              {s.recent_activity.map((act) => (
                <div key={`${act.kind}-${act.id}`} className="flex items-center justify-between py-2.5 text-xs">
                  <div className="flex items-center gap-2">
                    <Badge variant={act.kind === 'paid' ? 'success' : 'warning'}>
                      {act.kind === 'paid' ? 'پرداخت' : 'مغایرت'}
                    </Badge>
                    <span className="font-medium">{act.title}</span>
                  </div>
                  <div className="flex items-center gap-3 tabular-nums">
                    {act.amount_rial !== null && (
                      <span className="font-semibold">{formatRial(act.amount_rial)}</span>
                    )}
                    <span className="text-muted-foreground">{formatRelativeTimeFa(act.at)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </MerchantShell>
  );
}
