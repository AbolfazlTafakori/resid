'use client';

import { BarChart3 } from 'lucide-react';
import * as React from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { QueryErrorBanner } from '@/components/ui/query-state';
import { Skeleton } from '@/components/ui/skeleton';
import { formatJalaliShortDate, formatNumberFa, toPersianDigits } from '@/lib/format';

interface TooltipPayloadItem {
  payload?: {
    dateLabel?: string;
    toman?: number;
    count?: number;
    unmatched?: number;
  };
}

function RevenueTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: TooltipPayloadItem[];
}) {
  const data = payload?.[0]?.payload;
  if (!active || !data) return null;
  return (
    <div
      dir="rtl"
      className="rounded-xl border border-border/90 bg-popover/95 px-3 py-2.5 text-xs text-popover-foreground shadow-elevated backdrop-blur-md"
    >
      <p className="font-semibold text-foreground">{data.dateLabel}</p>
      <div className="mt-1.5 flex items-center gap-2 tabular-nums">
        <span className="h-2 w-2 rounded-full bg-primary" aria-hidden="true" />
        <span className="font-bold text-primary">
          {formatNumberFa(data.toman ?? 0)} تومان
        </span>
        <span className="text-muted-foreground">({toPersianDigits(data.count ?? 0)} سفارش)</span>
      </div>
    </div>
  );
}

function UnmatchedTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: TooltipPayloadItem[];
}) {
  const data = payload?.[0]?.payload;
  if (!active || !data) return null;
  return (
    <div
      dir="rtl"
      className="rounded-xl border border-border/90 bg-popover/95 px-3 py-2.5 text-xs text-popover-foreground shadow-elevated backdrop-blur-md"
    >
      <p className="font-semibold text-foreground">{data.dateLabel}</p>
      <div className="mt-1.5 flex items-center gap-2 tabular-nums">
        <span className="h-2 w-2 rounded-full bg-amber-500" aria-hidden="true" />
        <span className="font-bold text-amber-700 dark:text-amber-400">
          {toPersianDigits(data.unmatched ?? 0)} پیام تطبیق‌نشده
        </span>
      </div>
    </div>
  );
}

export function useContainerWidth(defaultWidth: number) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [width, setWidth] = React.useState(defaultWidth);

  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const initial = Math.floor(el.getBoundingClientRect().width);
    if (initial > 0) setWidth(initial);
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      const nextWidth = Math.floor(entries[0]?.contentRect.width ?? 0);
      if (nextWidth > 0) {
        setWidth((prev) => (Math.abs(prev - nextWidth) >= 4 ? nextWidth : prev));
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return { ref, width };
}

function formatAxisToman(val: number): string {
  if (val >= 1_000_000) {
    const m = (val / 1_000_000).toFixed(val % 1_000_000 === 0 ? 0 : 1);
    return `${toPersianDigits(m)}M`;
  }
  return toPersianDigits(val.toLocaleString('en-US'));
}

export function DashboardCharts({
  revenueSeries30d,
  unmatchedSeries14d,
  loading = false,
  error = null,
  onRetry,
}: {
  revenueSeries30d: Array<{ date_iso: string; paid_total_rial: number; paid_count: number }>;
  unmatchedSeries14d: Array<{ date_iso: string; unmatched_count: number }>;
  loading?: boolean;
  error?: unknown;
  onRetry?: () => void;
}) {
  const areaBox = useContainerWidth(280);
  const barBox = useContainerWidth(280);

  const revenueChartData = React.useMemo(
    () =>
      revenueSeries30d.map((pt) => ({
        dateLabel: formatJalaliShortDate(pt.date_iso),
        shortLabel: formatJalaliShortDate(pt.date_iso).slice(5),
        toman: Math.floor(pt.paid_total_rial / 10),
        count: pt.paid_count,
      })),
    [revenueSeries30d],
  );

  const unmatchedChartData = React.useMemo(
    () =>
      unmatchedSeries14d.map((pt) => ({
        dateLabel: formatJalaliShortDate(pt.date_iso),
        shortLabel: formatJalaliShortDate(pt.date_iso).slice(5),
        unmatched: pt.unmatched_count,
      })),
    [unmatchedSeries14d],
  );

  const totalRevenue30dToman = React.useMemo(
    () => revenueChartData.reduce((sum, item) => sum + item.toman, 0),
    [revenueChartData],
  );
  const totalUnmatched14d = React.useMemo(
    () => unmatchedChartData.reduce((sum, item) => sum + item.unmatched, 0),
    [unmatchedChartData],
  );

  if (loading) {
    return (
      <div className="grid gap-6 lg:grid-cols-3">
        <Skeleton className="h-80 w-full rounded-2xl lg:col-span-2" />
        <Skeleton className="h-80 w-full rounded-2xl" />
      </div>
    );
  }

  if (error) {
    return <QueryErrorBanner error={error} title="خطا در دریافت داده‌های نمودار" onRetry={onRetry} />;
  }

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <Card className="min-w-0 rounded-2xl lg:col-span-2">
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2 pb-3">
          <div>
            <CardTitle>روند فروش تاییدشده (۳۰ روز اخیر)</CardTitle>
            <CardDescription className="mt-0.5">
              مبالغ روزانه به تومان بر مبنای زمان تهران
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
            <span className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
              <span className="h-2 w-2 rounded-full bg-primary" aria-hidden="true" />
              <span>پرداخت موفق</span>
            </span>
            <div className="rounded-lg border border-border/70 bg-muted/40 px-2.5 py-1">
              <span className="text-muted-foreground">مجموع دوره: </span>
              <strong className="text-primary">
                {formatNumberFa(totalRevenue30dToman)} تومان
              </strong>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {revenueChartData.length === 0 ? (
            <EmptyState
              icon={BarChart3}
              title="داده‌ای برای نمودار فروش ثبت نشده است"
              description="پس از ثبت اولین تراکنش تاییدشده، روند روزانه در این نمودار ترسیم می‌شود."
            />
          ) : (
            <div
              ref={areaBox.ref}
              dir="ltr"
              role="img"
              aria-label="نمودار روند فروش تاییدشده ۳۰ روز اخیر به تومان"
              className="h-64 w-full overflow-hidden"
            >
              <AreaChart
                width={areaBox.width}
                height={256}
                data={revenueChartData}
                margin={{ top: 10, right: 12, left: 4, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="tazhadRevenueFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="hsl(var(--chart-1))" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="hsl(var(--chart-1))" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="hsl(var(--border))"
                  strokeOpacity={0.7}
                  vertical={false}
                />
                <XAxis
                  dataKey="shortLabel"
                  interval={4}
                  tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
                  tickLine={false}
                  axisLine={false}
                  width={64}
                  tickFormatter={formatAxisToman}
                />
                <Tooltip
                  cursor={{ stroke: 'hsl(var(--chart-1))', strokeWidth: 1, strokeDasharray: '4 4' }}
                  content={<RevenueTooltip />}
                />
                <Area
                  isAnimationActive={false}
                  type="monotone"
                  dataKey="toman"
                  stroke="hsl(var(--chart-1))"
                  strokeWidth={2.25}
                  activeDot={{ r: 5, strokeWidth: 2, stroke: 'hsl(var(--card))' }}
                  fillOpacity={1}
                  fill="url(#tazhadRevenueFill)"
                />
              </AreaChart>
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="min-w-0 rounded-2xl">
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2 pb-3">
          <div>
            <CardTitle>روند مغایرت‌ها (۱۴ روز اخیر)</CardTitle>
            <CardDescription className="mt-0.5">
              پیام‌های نامعتبر یا تطبیق‌نشده روزانه
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
            <span className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
              <span className="h-2 w-2 rounded-full bg-amber-500" aria-hidden="true" />
              <span>نیازمند بررسی</span>
            </span>
            <div className="rounded-lg border border-border/70 bg-muted/40 px-2.5 py-1">
              <span className="text-muted-foreground">کل: </span>
              <strong className="text-amber-700 dark:text-amber-400">
                {toPersianDigits(totalUnmatched14d)}
              </strong>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {unmatchedChartData.length === 0 ? (
            <EmptyState
              icon={BarChart3}
              title="داده‌ای برای مغایرت‌ها وجود ندارد"
              description="طی ۱۴ روز گذشته مورد تطبیق‌نشده‌ای در این نمودار ثبت نشده است."
            />
          ) : (
            <div
              ref={barBox.ref}
              dir="ltr"
              role="img"
              aria-label="نمودار پیامک‌های تطبیق‌نشده ۱۴ روز اخیر"
              className="h-64 w-full overflow-hidden"
            >
              <BarChart
                width={barBox.width}
                height={256}
                data={unmatchedChartData}
                margin={{ top: 10, right: 8, left: 0, bottom: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="hsl(var(--border))"
                  strokeOpacity={0.7}
                  vertical={false}
                />
                <XAxis
                  dataKey="shortLabel"
                  interval={2}
                  tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
                  tickLine={false}
                  axisLine={false}
                  width={34}
                  tickFormatter={(v: number) => toPersianDigits(v)}
                />
                <Tooltip
                  cursor={{ fill: 'hsl(var(--muted) / 0.45)', radius: 6 }}
                  content={<UnmatchedTooltip />}
                />
                <Bar
                  isAnimationActive={false}
                  dataKey="unmatched"
                  fill="hsl(var(--chart-3))"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={26}
                />
              </BarChart>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
