'use client';

import { ArrowUpLeft, Download, RefreshCw, Wallet } from 'lucide-react';
import Link from 'next/link';
import { MerchantShell } from '@/components/merchant-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { formatJalaliDateTime, toPersianDigits } from '@/lib/format';
import { useMerchantSettings } from '@/lib/merchant-settings';

const money = (value: number) => value.toLocaleString('fa-IR') + ' ریال';

export default function MerchantSettlement() {
  const query = useMerchantSettings();
  const report = query.data?.settlement;
  const exportCsv = () => {
    if (!report) return;
    const fields = [
      'paid_count',
      'gross_rial',
      'fee_rial',
      'net_rial',
      'paid_review_count',
      'paid_review_rial',
    ] as const;
    const csv = fields.join(',') + '\r\n' + fields.map((key) => report[key]).join(',');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'TazhadPAY-settlement-' + new Date().toISOString().slice(0, 10) + '.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <MerchantShell
      title="گزارش تسویه"
      subtitle="گزارش تجمیعی فروشگاه از آغاز فعالیت، به ریال"
      actions={
        <>
          <Button
            type="button"
            variant="outline"
            disabled={query.isFetching}
            onClick={() => void query.refetch()}
          >
            <RefreshCw className="size-4" />
            {query.isFetching ? 'در حال دریافت…' : 'به‌روزرسانی'}
          </Button>
          <Button
            type="button"
            onClick={exportCsv}
            disabled={!report || query.isError || query.isFetching}
          >
            <Download className="size-4" />
            خروجی CSV
          </Button>
        </>
      }
    >
      {query.isLoading ? (
        <Skeleton className="h-64 rounded-2xl" />
      ) : query.isError || !report ? (
        <Card>
          <CardContent className="p-6 text-sm" role="status">
            {query.isError
              ? 'گزارش دریافت نشد. دوباره به‌روزرسانی کنید.'
              : 'هنوز گزارشی برای این فروشگاه موجود نیست.'}
          </CardContent>
        </Card>
      ) : (
        <div className="grid items-start gap-5 lg:grid-cols-5">
          <Card className="min-w-0 overflow-hidden lg:col-span-3">
            <CardHeader className="gap-3 bg-gradient-to-l from-primary/10 to-card p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <CardTitle className="flex items-center gap-2">
                  <Wallet className="size-5 text-primary" />
                  فروش خالص
                </CardTitle>
                <Badge variant="blue">{toPersianDigits(report.paid_count)} پرداخت تأییدشده</Badge>
              </div>
              <strong className="text-2xl font-extrabold tabular-nums text-primary [overflow-wrap:anywhere] sm:text-3xl">
                {money(report.net_rial)}
              </strong>
              <CardDescription className="[overflow-wrap:anywhere]">
                {query.data?.name} · {query.data?.plan?.display_name_fa ?? 'بدون پلن'}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5 p-6">
              <dl className="divide-y text-sm">
                {(
                  [
                    ['فروش ناخالص', report.gross_rial],
                    ['کارمزد ثبت‌شده', report.fee_rial],
                    ['خالص پس از کارمزد', report.net_rial],
                  ] as const
                ).map(([label, amount]) => (
                  <div key={label} className="flex flex-wrap justify-between gap-2 py-4 first:pt-0">
                    <dt className="text-muted-foreground">{label}</dt>
                    <dd className="font-semibold tabular-nums [overflow-wrap:anywhere]">
                      {money(amount)}
                    </dd>
                  </div>
                ))}
              </dl>
              <p className="rounded-xl bg-muted/60 p-4 text-sm leading-7">
                این گزارش مبلغ واریزهای قبلی به حساب شما را کسر نمی‌کند. برای تعیین ماندهٔ قابل
                تسویه، سوابق واریز را با مدیر بررسی کنید.
              </p>
              <p className="text-xs text-muted-foreground">
                آخرین دریافت گزارش ·{' '}
                {toPersianDigits(formatJalaliDateTime(new Date(query.dataUpdatedAt).toISOString()))}
              </p>
            </CardContent>
          </Card>
          <Card className="min-w-0 lg:col-span-2">
            <CardHeader>
              <CardTitle>در انتظار بررسی</CardTitle>
              <CardDescription>
                این سفارش‌ها تا زمان تأیید در مجموع فروش محاسبه نمی‌شوند.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <strong className="text-xl tabular-nums [overflow-wrap:anywhere]">
                  {money(report.paid_review_rial)}
                </strong>
                <Badge variant="warning">{toPersianDigits(report.paid_review_count)} سفارش</Badge>
              </div>
              <Button asChild variant="outline" className="w-full">
                <Link href="/panel/orders">
                  بررسی سفارش‌ها <ArrowUpLeft className="size-4" />
                </Link>
              </Button>
              <Button asChild variant="ghost" className="w-full">
                <Link href="/panel/sales">
                  گزارش فروش در بازهٔ زمانی <ArrowUpLeft className="size-4" />
                </Link>
              </Button>
            </CardContent>
          </Card>
        </div>
      )}
    </MerchantShell>
  );
}
