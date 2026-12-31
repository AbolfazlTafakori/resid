'use client';

import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, Coins, Download, Info, Percent, Receipt, Wallet } from 'lucide-react';
import * as React from 'react';
import { AdminShell } from '@/components/admin-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { JalaliDateRangePicker } from '@/components/ui/jalali-date-range-picker';
import { QueryErrorBanner } from '@/components/ui/query-state';
import { TableSkeleton } from '@/components/ui/skeleton';
import { StatCard } from '@/components/ui/stat-card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { bffFetch, buildBffCsvUrl } from '@/lib/api-client';
import {
  formatRial,
  formatToman,
  formatTomanParts,
  jalaliStringToUtcRange,
  toPersianDigits,
} from '@/lib/format';

interface SettlementRow {
  merchant_id: string;
  merchant_name: string;
  merchant_slug: string;
  plan_name: string;
  plan_display_name_fa: string;
  fee_percent: string;
  paid_count: number;
  gross_rial: number;
  fee_rial: number;
  net_rial: number;
  paid_review_count: number;
  paid_review_rial: number;
}

interface SettlementResponse {
  items: SettlementRow[];
  totals: {
    paid_count: number;
    gross_rial: number;
    fee_rial: number;
    net_rial: number;
    paid_review_count: number;
  };
}

export default function SettlementPage() {
  const [fromStr, setFromStr] = React.useState('');
  const [toStr, setToStr] = React.useState('');

  const fromIso = fromStr ? jalaliStringToUtcRange(fromStr, 'start') : undefined;
  const toIso = toStr ? jalaliStringToUtcRange(toStr, 'end') : undefined;

  const query = useQuery({
    queryKey: ['settlement', fromIso ?? '', toIso ?? ''],
    queryFn: () => {
      const qs = new URLSearchParams();
      if (fromIso) qs.set('from', fromIso);
      if (toIso) qs.set('to', toIso);
      const suffix = qs.toString() ? `?${qs.toString()}` : '';
      return bffFetch<SettlementResponse>(`settlement${suffix}`);
    },
  });

  const data = query.data;
  const csvUrl = buildBffCsvUrl('settlement', { from: fromIso, to: toIso });
  const gross = data ? formatTomanParts(data.totals.gross_rial) : null;
  const fee = data ? formatTomanParts(data.totals.fee_rial) : null;
  const net = data ? formatTomanParts(data.totals.net_rial) : null;

  return (
    <AdminShell
      title="گزارش تسویه و کارمزد"
      subtitle="محاسبه ریالی کارمزد بر اساس پلن هر فروشنده (فقط گزارشی — بدون کسر خودکار)"
      actions={
        <Button asChild variant="outline" size="sm">
          <a href={csvUrl} download>
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>خروجی CSV</span>
          </a>
        </Button>
      }
    >
      <div className="mb-5 flex items-start gap-2.5 rounded-2xl border border-primary/25 bg-primary/5 px-4 py-3 text-xs leading-6 text-foreground">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
        <span>
          <strong>گزارش محاسباتی بدون عملیات انتقال وجه:</strong> ارقام زیر صرفاً از روی تراکنش‌های موفق و
          نرخ پلن هر پذیرنده محاسبه می‌شوند و نشان‌دهندهٔ انجام تسویه بانکی یا کسر خودکار نیستند.
        </span>
      </div>

      <Card className="mb-6">
        <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
          <span className="text-xs font-medium text-muted-foreground">
            فیلتر بازه زمانی محاسبه تسویه (بر اساس تقویم شمسی و زمان تهران):
          </span>
          <div className="w-full sm:w-72">
            <JalaliDateRangePicker
              fromJalali={fromStr}
              toJalali={toStr}
              onChange={(next) => {
                setFromStr(next.from);
                setToStr(next.to);
              }}
            />
          </div>
        </CardContent>
      </Card>

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="فروش ناخالص تاییدشده"
          value={gross ? gross.tomanNumber : null}
          unit="تومان"
          remainderBadge={gross?.remainderText}
          sub={data ? formatRial(data.totals.gross_rial) : ''}
          icon={Coins}
          tone="blue"
          loading={query.isLoading}
        />
        <StatCard
          title="جمع کارمزد (گزارشی)"
          value={fee ? fee.tomanNumber : null}
          unit="تومان"
          remainderBadge={fee?.remainderText}
          sub={data ? formatRial(data.totals.fee_rial) : ''}
          icon={Percent}
          tone="amber"
          loading={query.isLoading}
        />
        <StatCard
          title="خالص تسویه"
          value={net ? net.tomanNumber : null}
          unit="تومان"
          remainderBadge={net?.remainderText}
          sub={data ? formatRial(data.totals.net_rial) : ''}
          icon={Wallet}
          tone="emerald"
          loading={query.isLoading}
        />
        <StatCard
          title="تعداد موفق / در بررسی"
          value={
            data
              ? `${toPersianDigits(data.totals.paid_count)} / ${toPersianDigits(data.totals.paid_review_count)}`
              : null
          }
          unit="تراکنش"
          sub="سفارش‌های تاییدشده و نیازمند تایید سقف"
          icon={CheckCircle2}
          tone="sky"
          loading={query.isLoading}
        />
      </div>

      <Card>
        <CardContent className="pt-5">
          {query.isLoading ? (
            <TableSkeleton rows={5} cols={7} />
          ) : query.isError ? (
            <QueryErrorBanner
              error={query.error}
              title="دریافت گزارش تسویه و کارمزد انجام نشد."
              onRetry={() => void query.refetch()}
            />
          ) : !data || data.items.length === 0 ? (
            <EmptyState
              icon={Receipt}
              title="داده‌ای برای این بازه وجود ندارد"
              description="تراکنش پرداخت‌شده‌ای در بازه انتخابی یافت نشد."
            />
          ) : (
            <>
              <div className="grid gap-3 md:hidden">
                {data.items.map((row) => (
                  <div key={row.merchant_id} className="space-y-2.5 rounded-2xl border border-border/80 bg-card p-4 shadow-card">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-bold">{row.merchant_name}</div>
                        <div dir="ltr" className="font-mono text-[11px] text-muted-foreground">
                          {row.merchant_slug}
                        </div>
                      </div>
                      <Badge variant="outline">
                        {row.plan_display_name_fa} ({toPersianDigits(row.fee_percent)}٪)
                      </Badge>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs tabular-nums">
                      <div>موفق: <strong>{toPersianDigits(row.paid_count)}</strong></div>
                      <div>ناخالص: {formatRial(row.gross_rial)}</div>
                      <div className="text-amber-700 dark:text-amber-400">کارمزد: {formatRial(row.fee_rial)}</div>
                      <div className="font-bold text-emerald-700 dark:text-emerald-400">خالص: {formatRial(row.net_rial)}</div>
                    </div>
                  </div>
                ))}
              </div>
              <div className="hidden md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>فروشنده</TableHead>
                      <TableHead>پلن / نرخ</TableHead>
                      <TableHead>تعداد موفق</TableHead>
                      <TableHead>جمع ناخالص (ریال)</TableHead>
                      <TableHead>کارمزد (ریال)</TableHead>
                      <TableHead>خالص (ریال)</TableHead>
                      <TableHead>نیازمند بررسی</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.items.map((row) => (
                      <TableRow key={row.merchant_id}>
                        <TableCell>
                          <div className="font-medium text-foreground">{row.merchant_name}</div>
                          <div dir="ltr" className="font-mono text-[11px] text-muted-foreground">
                            {row.merchant_slug}
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline">
                            {row.plan_display_name_fa} ({toPersianDigits(row.fee_percent)}٪)
                          </Badge>
                        </TableCell>
                        <TableCell className="tabular-nums font-medium">
                          {toPersianDigits(row.paid_count)}
                        </TableCell>
                        <TableCell className="tabular-nums text-xs">
                          {formatRial(row.gross_rial)}
                        </TableCell>
                        <TableCell className="tabular-nums text-xs text-amber-700 dark:text-amber-400">
                          {formatRial(row.fee_rial)}
                        </TableCell>
                        <TableCell className="tabular-nums text-xs font-bold text-emerald-700 dark:text-emerald-400">
                          {formatRial(row.net_rial)}
                        </TableCell>
                        <TableCell className="tabular-nums text-xs text-muted-foreground">
                          {toPersianDigits(row.paid_review_count)} ({formatToman(row.paid_review_rial)})
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </AdminShell>
  );
}
