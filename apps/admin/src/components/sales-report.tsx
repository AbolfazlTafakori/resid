'use client';

import { CalendarClock, TrendingDown, TrendingUp } from 'lucide-react';
import * as React from 'react';
import { Bar, BarChart, Tooltip, XAxis } from 'recharts';
import { useContainerWidth } from '@/components/dashboard-charts';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { JalaliDateRangePicker } from '@/components/ui/jalali-date-range-picker';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  BANK_LABELS_FA,
  formatJalaliDateTime,
  formatJalaliShortDate,
  formatNumberFa,
  formatRial,
  formatToman,
  formatTomanParts,
  jalaliStringToUtcRange,
  toPersianDigits,
} from '@/lib/format';
import { describeChangeFa } from '@/lib/sales';

export interface ShopSales {
  merchant_id: string;
  merchant_name: string;
  paid_count: number;
  gross_rial: number;
  average_rial: number;
  previous_gross_rial: number;
  reversed_count: number;
  reversed_rial: number;
  last_paid_at: string | null;
  by_day: Array<{ day: string; paid_count: number; gross_rial: number }>;
  by_card: Array<{
    bank_code: string;
    card_number_masked: string;
    paid_count: number;
    gross_rial: number;
  }>;
}

const PRESETS = [
  { days: 1, label: 'امروز' },
  { days: 7, label: '7 روز' },
  { days: 30, label: '30 روز' },
  { days: 90, label: '90 روز' },
];

/** The chosen period and the controls that change it. */
export function useSalesPeriod() {
  const [days, setDays] = React.useState(30);
  const [range, setRange] = React.useState({ from: '', to: '' });
  const params: Record<string, string | undefined> = range.from
    ? {
        from: jalaliStringToUtcRange(range.from, 'start'),
        to: range.to ? jalaliStringToUtcRange(range.to, 'end') : undefined,
      }
    : { days: String(days) };
  const query = new URLSearchParams(
    Object.entries(params).filter((entry): entry is [string, string] => Boolean(entry[1])),
  ).toString();

  const picker = (
    <Card className="mb-6">
      <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="بازه گزارش">
          {PRESETS.map((preset) => {
            const active = !range.from && days === preset.days;
            return (
              <Button
                key={preset.days}
                type="button"
                size="sm"
                variant={active ? 'default' : 'outline'}
                aria-pressed={active}
                onClick={() => {
                  setDays(preset.days);
                  setRange({ from: '', to: '' });
                }}
              >
                {toPersianDigits(preset.label)}
              </Button>
            );
          })}
        </div>
        <div className="w-full sm:w-72">
          <JalaliDateRangePicker fromJalali={range.from} toJalali={range.to} onChange={setRange} />
        </div>
      </CardContent>
    </Card>
  );
  return { params, query, picker };
}

interface DayPoint {
  label: string;
  short: string;
  gross: number;
  count: number;
}

function DayTooltip({ active, payload }: { active?: boolean; payload?: Array<{ payload?: DayPoint }> }) {
  const point = payload?.[0]?.payload;
  if (!active || !point) return null;
  return (
    <div
      dir="rtl"
      className="rounded-lg border border-border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-elevated"
    >
      <p className="text-muted-foreground">{point.label}</p>
      <p className="mt-1 font-bold tabular-nums">{formatToman(point.gross)}</p>
      <p className="text-muted-foreground tabular-nums">{toPersianDigits(point.count)} پرداخت</p>
    </div>
  );
}

function DailySales({ shop }: { shop: ShopSales }) {
  const box = useContainerWidth(360);
  const data: DayPoint[] = shop.by_day.map((day) => ({
    label: formatJalaliShortDate(`${day.day}T12:00:00+03:30`),
    short: formatJalaliShortDate(`${day.day}T12:00:00+03:30`).slice(5),
    gross: day.gross_rial,
    count: day.paid_count,
  }));
  return (
    <div ref={box.ref} dir="ltr" className="h-28 w-full overflow-hidden">
      <BarChart width={box.width} height={112} data={data} margin={{ top: 4, right: 0, left: 0, bottom: 0 }}>
        <XAxis
          dataKey="short"
          interval="preserveStartEnd"
          minTickGap={28}
          tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }}
          tickLine={false}
          axisLine={{ stroke: 'hsl(var(--border))' }}
        />
        <Tooltip cursor={{ fill: 'hsl(var(--muted) / 0.6)' }} content={<DayTooltip />} />
        <Bar
          isAnimationActive={false}
          dataKey="gross"
          fill="hsl(var(--chart-1))"
          radius={[4, 4, 0, 0]}
          maxBarSize={22}
        />
      </BarChart>
    </div>
  );
}

function Change({ shop }: { shop: ShopSales }) {
  const change = describeChangeFa(shop.gross_rial, shop.previous_gross_rial);
  if (!change) return null;
  const Icon = change.direction === 'down' ? TrendingDown : TrendingUp;
  return (
    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground tabular-nums">
      {change.direction !== 'same' && (
        <Icon
          aria-hidden="true"
          className={
            change.direction === 'up'
              ? 'h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400'
              : 'h-3.5 w-3.5 text-red-700 dark:text-red-400'
          }
        />
      )}
      {change.text}
    </span>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[11px] text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 text-sm font-semibold tabular-nums">{value}</dd>
    </div>
  );
}

/** One shop on its own: how much it sold, how it is going and which cards took the money. */
export function ShopSalesCard({
  shop,
  share,
  actions,
}: {
  shop: ShopSales;
  /** Part of all shops' sales, from 0 to 1. */
  share?: number;
  actions?: React.ReactNode;
}) {
  const gross = formatTomanParts(shop.gross_rial);
  return (
    <Card>
      <CardContent className="space-y-4 p-5">
        <div className="flex items-start justify-between gap-3">
          <h2 className="min-w-0 truncate text-sm font-bold">{shop.merchant_name}</h2>
          {actions}
        </div>
        <div>
          <div className="flex flex-wrap items-baseline gap-1.5 tabular-nums">
            <span className="text-2xl font-extrabold leading-none tracking-tight">
              {gross.tomanNumber}
            </span>
            <span className="text-xs font-semibold text-muted-foreground">تومان</span>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="text-[11px] text-muted-foreground tabular-nums">
              {formatRial(shop.gross_rial)}
            </span>
            <Change shop={shop} />
          </div>
        </div>

        {shop.gross_rial > 0 && <DailySales shop={shop} />}

        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Fact label="پرداخت موفق" value={toPersianDigits(shop.paid_count)} />
          <Fact label="میانگین هر پرداخت" value={formatToman(Math.floor(shop.average_rial / 10) * 10)} />
          {share !== undefined && (
            <Fact label="سهم از کل فروش" value={`${toPersianDigits(Math.round(share * 100))}٪`} />
          )}
          {shop.reversed_count > 0 && (
            <Fact
              label={`برگشتی (${toPersianDigits(shop.reversed_count)} مورد)`}
              value={formatToman(shop.reversed_rial)}
            />
          )}
        </dl>

        {shop.by_card.length > 0 && (
          <ul className="space-y-1.5 border-t border-border pt-3 text-xs">
            {shop.by_card.map((card) => (
              <li key={card.card_number_masked} className="flex flex-wrap justify-between gap-2">
                <span className="text-muted-foreground">
                  {BANK_LABELS_FA[card.bank_code] ?? card.bank_code}{' '}
                  <bdi dir="ltr" className="font-mono">
                    {card.card_number_masked.slice(-4)}
                  </bdi>
                </span>
                <span className="tabular-nums">
                  {formatToman(card.gross_rial)} در {toPersianDigits(card.paid_count)} پرداخت
                </span>
              </li>
            ))}
          </ul>
        )}
        <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
          آخرین فروش: {shop.last_paid_at ? formatJalaliDateTime(shop.last_paid_at) : 'هنوز فروشی ندارد'}
        </p>
      </CardContent>
    </Card>
  );
}

/** The same numbers as the cards, side by side. */
export function ShopSalesTable({ shops }: { shops: ShopSales[] }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>فروشگاه</TableHead>
          <TableHead>فروش (ریال)</TableHead>
          <TableHead>پرداخت موفق</TableHead>
          <TableHead>میانگین (ریال)</TableHead>
          <TableHead>برگشتی (ریال)</TableHead>
          <TableHead>دوره قبل (ریال)</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {shops.map((shop) => (
          <TableRow key={shop.merchant_id}>
            <TableCell className="font-medium">{shop.merchant_name}</TableCell>
            <TableCell className="font-bold tabular-nums">{formatNumberFa(shop.gross_rial)}</TableCell>
            <TableCell className="tabular-nums">{toPersianDigits(shop.paid_count)}</TableCell>
            <TableCell className="tabular-nums">{formatNumberFa(shop.average_rial)}</TableCell>
            <TableCell className="tabular-nums">{formatNumberFa(shop.reversed_rial)}</TableCell>
            <TableCell className="tabular-nums text-muted-foreground">
              {formatNumberFa(shop.previous_gross_rial)}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
