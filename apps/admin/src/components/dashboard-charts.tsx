'use client';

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
        <span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden="true" />
        <span className="font-bold text-emerald-700 dark:text-emerald-400">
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
    if (!el || typeof ResizeObserver === 'undefined') return;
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
}: {
  revenueSeries30d: Array<{ date_iso: string; paid_total_rial: number; paid_count: number }>;
  unmatchedSeries14d: Array<{ date_iso: string; unmatched_count: number }>;
}) {
  const areaBox = useContainerWidth(640);
  const barBox = useContainerWidth(320);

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

  return (
    <div className="mt-6 grid gap-6 lg:grid-cols-3">
      <Card className="lg:col-span-2">
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2 pb-3">
          <div>
            <CardTitle>روند فروش تاییدشده (30 روز اخیر)</CardTitle>
            <CardDescription className="mt-0.5">
              مبالغ روزانه به تومان بر مبنای زمان تهران
            </CardDescription>
          </div>
          <div className="rounded-lg border border-border/70 bg-muted/40 px-2.5 py-1 text-xs tabular-nums">
            <span className="text-muted-foreground">مجموع دوره: </span>
            <strong className="text-emerald-700 dark:text-emerald-400">
              {formatNumberFa(totalRevenue30dToman)} تومان
            </strong>
          </div>
        </CardHeader>
        <CardContent>
          <div ref={areaBox.ref} dir="ltr" className="h-64 w-full overflow-hidden">
            <AreaChart
              width={areaBox.width}
              height={256}
              data={revenueChartData}
              margin={{ top: 10, right: 12, left: 4, bottom: 0 }}
            >
              <defs>
                <linearGradient id="residRevenueFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="hsl(var(--chart-1))" stopOpacity={0.32} />
                  <stop offset="95%" stopColor="hsl(var(--chart-1))" stopOpacity={0.01} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" strokeOpacity={0.7} vertical={false} />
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
                fill="url(#residRevenueFill)"
              />
            </AreaChart>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2 pb-3">
          <div>
            <CardTitle>پیامک‌های مغایر (14 روز اخیر)</CardTitle>
            <CardDescription className="mt-0.5">موارد نامعتبر یا تطبیق‌نشده روزانه</CardDescription>
          </div>
          <div className="rounded-lg border border-border/70 bg-muted/40 px-2.5 py-1 text-xs tabular-nums">
            <span className="text-muted-foreground">کل: </span>
            <strong className="text-amber-700 dark:text-amber-400">
              {toPersianDigits(totalUnmatched14d)}
            </strong>
          </div>
        </CardHeader>
        <CardContent>
          <div ref={barBox.ref} dir="ltr" className="h-64 w-full overflow-hidden">
            <BarChart
              width={barBox.width}
              height={256}
              data={unmatchedChartData}
              margin={{ top: 10, right: 8, left: 0, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" strokeOpacity={0.7} vertical={false} />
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
        </CardContent>
      </Card>
    </div>
  );
}
