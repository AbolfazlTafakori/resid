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
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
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
    <div dir="rtl" className="rounded-lg border bg-popover p-2.5 text-xs text-popover-foreground shadow-lg">
      <p className="font-semibold">{data.dateLabel}</p>
      <p className="mt-1 text-emerald-700 dark:text-emerald-400 tabular-nums">
        {formatNumberFa(data.toman ?? 0)} تومان ({toPersianDigits(data.count ?? 0)} سفارش)
      </p>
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
    <div dir="rtl" className="rounded-lg border bg-popover p-2.5 text-xs text-popover-foreground shadow-lg">
      <p className="font-semibold">{data.dateLabel}</p>
      <p className="mt-1 text-amber-700 dark:text-amber-400 tabular-nums">
        {toPersianDigits(data.unmatched ?? 0)} پیام تطبیق‌نشده
      </p>
    </div>
  );
}

function useContainerWidth(defaultWidth: number) {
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

  return (
    <div className="mt-6 grid gap-6 lg:grid-cols-3">
      <Card className="lg:col-span-2">
        <CardHeader className="pb-2">
          <CardTitle>روند فروش تاییدشده (۳۰ روز اخیر)</CardTitle>
          <p className="text-xs text-muted-foreground">مبالغ روزانه به تومان بر مبنای زمان تهران</p>
        </CardHeader>
        <CardContent>
          <div ref={areaBox.ref} dir="ltr" className="h-64 w-full overflow-hidden">
            <AreaChart
              width={areaBox.width}
              height={256}
              data={revenueChartData}
              margin={{ top: 10, right: 12, left: 0, bottom: 0 }}
            >
              <defs>
                <linearGradient id="residRevenueFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="hsl(var(--chart-1))" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="hsl(var(--chart-1))" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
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
                width={52}
                tickFormatter={(v: number) => toPersianDigits(v.toLocaleString('en-US'))}
              />
              <Tooltip content={<RevenueTooltip />} />
              <Area
                isAnimationActive={false}
                type="monotone"
                dataKey="toman"
                stroke="hsl(var(--chart-1))"
                strokeWidth={2}
                fillOpacity={1}
                fill="url(#residRevenueFill)"
              />
            </AreaChart>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle>پیامک‌های مغایر (۱۴ روز اخیر)</CardTitle>
          <p className="text-xs text-muted-foreground">موارد نامعتبر یا تطبیق‌نشده روزانه</p>
        </CardHeader>
        <CardContent>
          <div ref={barBox.ref} dir="ltr" className="h-64 w-full overflow-hidden">
            <BarChart
              width={barBox.width}
              height={256}
              data={unmatchedChartData}
              margin={{ top: 10, right: 8, left: 0, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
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
                width={32}
                tickFormatter={(v: number) => toPersianDigits(v)}
              />
              <Tooltip content={<UnmatchedTooltip />} />
              <Bar
                isAnimationActive={false}
                dataKey="unmatched"
                fill="hsl(var(--chart-3))"
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
