'use client';

import { useQuery } from '@tanstack/react-query';
import { ExternalLink, Link2 } from 'lucide-react';
import Link from 'next/link';
import * as React from 'react';
import { AdminShell } from '@/components/admin-shell';
import { useMerchantScope } from '@/components/merchant-scope';
import { PaginationControls } from '@/components/pagination-controls';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { CopyButton } from '@/components/ui/copy-button';
import { EmptyState } from '@/components/ui/empty-state';
import { Input, Select } from '@/components/ui/input';
import { JalaliDateRangePicker } from '@/components/ui/jalali-date-range-picker';
import { QueryErrorBanner } from '@/components/ui/query-state';
import { TableSkeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { bffFetch } from '@/lib/api-client';
import {
  BANK_LABELS_FA,
  formatJalaliDateTime,
  formatTomanParts,
  jalaliStringToUtcRange,
  ORDER_STATUS_FA,
  toPersianDigits,
} from '@/lib/format';

interface PaymentLinkItem {
  id: string;
  order_id: string;
  merchant_name: string;
  order_ref: string;
  base_amount_rial: number;
  code: number;
  total_amount_rial: number;
  status: 'pending' | 'paid' | 'expired' | 'cancelled';
  bank_code: string;
  card_number_masked: string;
  expires_at: string;
  viewed_at: string | null;
  paid_at: string | null;
  inbound_source: string | null;
  created_at: string;
}

const SOURCE_LABELS: Record<string, string> = {
  sms: 'پیامک بانکی',
  notification: 'اعلان اپ بانک',
  manual: 'تایید دستی اپراتور',
};

function statusBadgeVariant(status: PaymentLinkItem['status']) {
  switch (status) {
    case 'paid':
      return 'success' as const;
    case 'pending':
      return 'warning' as const;
    case 'expired':
    case 'cancelled':
      return 'secondary' as const;
  }
}

export default function PaymentLinksPage() {
  const { merchantId } = useMerchantScope();
  const [page, setPage] = React.useState(1);
  const [status, setStatus] = React.useState('');
  const [search, setSearch] = React.useState('');
  const [dateRange, setDateRange] = React.useState({ from: '', to: '' });

  const fromUtc = dateRange.from ? jalaliStringToUtcRange(dateRange.from, 'start') : '';
  const toUtc = dateRange.to ? jalaliStringToUtcRange(dateRange.to, 'end') : '';

  const query = useQuery({
    queryKey: ['admin-payment-links', merchantId, page, status, search, fromUtc, toUtc],
    queryFn: () => {
      const qs = new URLSearchParams({ page: String(page), limit: '25' });
      if (merchantId) qs.set('merchant_id', merchantId);
      if (status) qs.set('status', status);
      if (search.trim()) qs.set('search', search.trim());
      if (fromUtc) qs.set('from', fromUtc);
      if (toUtc) qs.set('to', toUtc);
      return bffFetch<{ items: PaymentLinkItem[]; total: number }>(`payment-links?${qs.toString()}`);
    },
  });

  const checkoutOrigin = (() => {
    if (typeof window === 'undefined') return '';
    const { origin, protocol, hostname, port } = window.location;
    if (port === '3000') return `${protocol}//${hostname}:3002`;
    if (hostname.startsWith('panel.')) {
      return `${protocol}//pay.${hostname.slice(6)}${port ? `:${port}` : ''}`;
    }
    return origin;
  })();

  const items = query.data?.items ?? [];

  return (
    <AdminShell
      title="لینک‌های پرداخت"
      subtitle="پیگیری وضعیت لینک‌های صادرشده برای ربات‌ها و وب‌سایت‌ها، بازدیدها و نرخ پرداخت"
    >
      <Card>
        <CardContent className="pt-5">
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <Input
              className="max-w-xs"
              placeholder="جستجو بر اساس شناسه لینک یا کد سفارش..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
            <div className="w-44">
              <Select
                aria-label="فیلتر وضعیت لینک"
                value={status}
                onChange={(e) => {
                  setStatus(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">همه وضعیت‌ها</option>
                <option value="pending">در انتظار</option>
                <option value="paid">پرداخت‌شده</option>
                <option value="expired">منقضی</option>
                <option value="cancelled">لغو شده</option>
              </Select>
            </div>
            <JalaliDateRangePicker
              fromJalali={dateRange.from}
              toJalali={dateRange.to}
              onChange={(next) => {
                setDateRange(next);
                setPage(1);
              }}
            />
            {(search || status || dateRange.from || dateRange.to) && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setSearch('');
                  setStatus('');
                  setDateRange({ from: '', to: '' });
                  setPage(1);
                }}
              >
                پاک‌سازی فیلترها
              </Button>
            )}
          </div>

          {query.isLoading ? (
            <TableSkeleton rows={6} cols={8} />
          ) : query.isError ? (
            <QueryErrorBanner error={query.error} onRetry={() => void query.refetch()} />
          ) : items.length === 0 ? (
            <EmptyState
              icon={Link2}
              title="اطلاعاتی برای این فیلتر پیدا نشد"
              description="با تغییر فیلترها یا ایجاد لینک جدید از طریق API، موارد اینجا نمایش داده می‌شوند."
            />
          ) : (
            <>
              <div className="grid gap-3 md:hidden">
                {items.map((item) => {
                  const linkUrl = `${checkoutOrigin}/p/${item.id}`;
                  const toman = formatTomanParts(item.total_amount_rial);
                  return (
                    <div key={item.id} className="space-y-2.5 rounded-2xl border border-border/80 bg-card p-4 shadow-card">
                      <div className="flex items-center justify-between gap-2">
                        <Link href={`/payment-links/${item.id}`} dir="ltr" className="font-mono text-xs font-bold text-primary hover:underline">
                          {item.order_ref}
                        </Link>
                        <Badge dot variant={statusBadgeVariant(item.status)}>
                          {ORDER_STATUS_FA[item.status] ?? item.status}
                        </Badge>
                      </div>
                      <div className="flex items-baseline justify-between gap-2 tabular-nums">
                        <span className="text-base font-extrabold">{toman.tomanNumber} تومان</span>
                        <span className="text-xs text-muted-foreground">{item.merchant_name}</span>
                      </div>
                      <div className="flex items-center justify-between gap-2 border-t border-border/60 pt-2">
                        <CopyButton value={linkUrl} label="کپی لینک" toastMessage="آدرس پرداخت کپی شد" variant="outline" size="sm" showText />
                        <Button variant="outline" size="sm" asChild>
                          <Link href={`/payment-links/${item.id}`}>جزئیات</Link>
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="hidden md:block">
                <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>تاریخ ایجاد</TableHead>
                  <TableHead>شناسه لینک</TableHead>
                  <TableHead>کد سفارش</TableHead>
                  <TableHead>فروشنده</TableHead>
                  <TableHead>مبلغ نهایی</TableHead>
                  <TableHead>وضعیت</TableHead>
                  <TableHead>زمان پرداخت / منبع</TableHead>
                  <TableHead>عملیات</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((item) => {
                  const linkUrl = `${checkoutOrigin}/p/${item.id}`;
                  const toman = formatTomanParts(item.total_amount_rial);
                  return (
                    <TableRow key={item.id}>
                      <TableCell className="whitespace-nowrap text-xs text-muted-foreground tabular-nums">
                        {formatJalaliDateTime(item.created_at)}
                      </TableCell>
                      <TableCell dir="ltr" className="text-end font-mono text-xs">
                        <div className="flex items-center justify-end gap-1">
                          <Link
                            href={`/payment-links/${item.id}`}
                            className="font-medium text-primary hover:underline"
                          >
                            {item.id.slice(0, 12)}…
                          </Link>
                          <CopyButton
                            value={linkUrl}
                            label="کپی آدرس"
                            toastMessage="آدرس پرداخت کپی شد"
                            size="icon"
                            className="h-6 w-6"
                          />
                        </div>
                      </TableCell>
                      <TableCell dir="ltr" className="whitespace-nowrap text-end font-mono text-xs font-medium">
                        {item.order_ref}
                      </TableCell>
                      <TableCell className="text-xs font-medium">{item.merchant_name}</TableCell>
                      <TableCell className="text-xs tabular-nums">
                        <div className="flex flex-wrap items-baseline gap-1">
                          <span className="font-bold text-foreground">{toman.tomanNumber} تومان</span>
                          {toman.remainderText && (
                            <span className="rounded bg-muted px-1 py-0.5 text-[10px] text-muted-foreground">
                              {toman.remainderText}
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 text-[11px] text-muted-foreground">
                          +{toPersianDigits(item.code)} ریال · {BANK_LABELS_FA[item.bank_code] ?? item.bank_code}
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge dot variant={statusBadgeVariant(item.status)}>
                          {ORDER_STATUS_FA[item.status] ?? item.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs">
                        {item.paid_at ? (
                          <div>
                            <div className="whitespace-nowrap tabular-nums">
                              {formatJalaliDateTime(item.paid_at)}
                            </div>
                            <div className="text-[11px] text-muted-foreground">
                              {item.inbound_source
                                ? (SOURCE_LABELS[item.inbound_source] ?? item.inbound_source)
                                : '—'}
                            </div>
                          </div>
                        ) : item.viewed_at ? (
                          <span className="text-muted-foreground">مشاهده‌شده</span>
                        ) : (
                          <span className="text-muted-foreground">باز نشده</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1.5">
                          <Button variant="outline" size="sm" asChild>
                            <Link href={`/payment-links/${item.id}`}>جزئیات</Link>
                          </Button>
                          {checkoutOrigin && (
                            <Button variant="ghost" size="icon" className="h-8 w-8" asChild>
                              <a
                                href={linkUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label="باز کردن چک‌اوت"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                              </a>
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
              </div>
            </>
          )}

          <PaginationControls
            page={page}
            limit={25}
            total={query.data?.total ?? 0}
            onPageChange={setPage}
          />
        </CardContent>
      </Card>
    </AdminShell>
  );
}
