'use client';

import { useQuery } from '@tanstack/react-query';
import {
  createColumnHelper,
  createSortedRowModel,
  rowSortingFeature,
  sortFn_alphanumeric,
  sortFn_basic,
  sortFn_datetime,
  sortFn_text,
  tableFeatures,
  useTable,
  type SortingState,
} from '@tanstack/react-table';
import { ArrowDownUp, ExternalLink, RotateCcw, ShoppingBag } from 'lucide-react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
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
import { useAdminPermissions } from '@/lib/admin-auth';
import { bffFetch, buildBffCsvUrl } from '@/lib/api-client';
import {
  cn,
  formatJalaliDateTime,
  formatRial,
  formatTomanParts,
  jalaliStringToUtcRange,
  normalizeInputDigits,
  ORDER_STATUS_FA,
  toPersianDigits,
} from '@/lib/format';

const VirtualListContainer = dynamic(
  () =>
    import('@/components/ui/virtual-table-wrapper').then((m) => m.VirtualListContainer<OrderItem>),
  { ssr: false },
);

interface OrderItem {
  id: string;
  merchant_id: string;
  merchant_order_ref: string;
  base_amount_rial: number;
  code: number;
  total_amount_rial: number;
  status: string;
  payment_method?: string;
  card_number_masked?: string;
  reserved_at: string;
  expires_at: string;
  paid_at: string | null;
}

interface CardOption {
  id: string;
  bank_code: string;
  card_number_masked: string;
}

const STATUS_CHIPS = [
  { value: '', label: 'همه', dot: 'bg-slate-400' },
  { value: 'pending', label: 'در انتظار', dot: 'bg-amber-500' },
  { value: 'paid_review', label: 'نیازمند بررسی', dot: 'bg-orange-500' },
  { value: 'paid', label: 'پرداخت‌شده', dot: 'bg-emerald-500' },
  { value: 'cooling', label: 'کول‌داون', dot: 'bg-sky-500' },
  { value: 'expired', label: 'منقضی', dot: 'bg-slate-400' },
  { value: 'cancelled', label: 'لغوشده', dot: 'bg-red-500' },
  { value: 'reversed', label: 'برگشت‌خورده', dot: 'bg-red-600' },
];

const features = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: {
    alphanumeric: sortFn_alphanumeric,
    basic: sortFn_basic,
    datetime: sortFn_datetime,
    text: sortFn_text,
  },
});

const columnHelper = createColumnHelper<typeof features, OrderItem>();

const STATUS_VARIANT: Record<string, 'success' | 'warning' | 'destructive' | 'secondary' | 'info'> = {
  paid: 'success',
  paid_review: 'warning',
  pending: 'warning',
  cooling: 'info',
  expired: 'secondary',
  cancelled: 'destructive',
  reversed: 'destructive',
};

function OrdersContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { merchantId } = useMerchantScope();
  const { me } = useAdminPermissions();

  const [page, setPage] = React.useState(1);
  const [limit, setLimit] = React.useState(25);
  const [status, setStatus] = React.useState(() => searchParams.get('status') ?? '');
  const [search, setSearch] = React.useState(() => searchParams.get('search') ?? '');
  const [minAmountRial, setMinAmountRial] = React.useState('');
  const [maxAmountRial, setMaxAmountRial] = React.useState('');
  const [cardId, setCardId] = React.useState('');
  const [fromJalali, setFromJalali] = React.useState('');
  const [toJalali, setToJalali] = React.useState('');
  const [sorting, setSorting] = React.useState<SortingState>([]);

  const merchantNameMap = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const m of me?.memberships ?? []) {
      map.set(m.merchantId, m.merchantName);
    }
    return map;
  }, [me?.memberships]);

  const activeMerchantForCards = merchantId || me?.memberships[0]?.merchantId || '';

  const cardsQuery = useQuery({
    queryKey: ['merchant-cards-filter', activeMerchantForCards],
    queryFn: () =>
      bffFetch<{ items: CardOption[] }>(`merchants/${activeMerchantForCards}/cards?page=1&limit=100`),
    enabled: Boolean(activeMerchantForCards),
  });

  const normalizedSearch = normalizeInputDigits(search).trim();
  const normalizedMin = normalizeInputDigits(minAmountRial).replace(/\D/g, '');
  const normalizedMax = normalizeInputDigits(maxAmountRial).replace(/\D/g, '');
  const fromIso = fromJalali ? jalaliStringToUtcRange(fromJalali, 'start') : undefined;
  const toIso = toJalali ? jalaliStringToUtcRange(toJalali, 'end') : undefined;

  const query = useQuery({
    queryKey: [
      'orders',
      merchantId,
      page,
      limit,
      status,
      normalizedSearch,
      normalizedMin,
      normalizedMax,
      cardId,
      fromIso,
      toIso,
    ],
    queryFn: () => {
      const qs = new URLSearchParams({ page: String(page), limit: String(limit) });
      if (merchantId) qs.set('merchant_id', merchantId);
      if (status) qs.set('status', status);
      if (normalizedSearch) qs.set('search', normalizedSearch);
      if (normalizedMin) qs.set('min_amount_rial', normalizedMin);
      if (normalizedMax) qs.set('max_amount_rial', normalizedMax);
      if (cardId) qs.set('card_id', cardId);
      if (fromIso) qs.set('from', fromIso);
      if (toIso) qs.set('to', toIso);
      return bffFetch<{ items: OrderItem[]; total: number }>(`orders?${qs.toString()}`);
    },
  });

  const columns = React.useMemo(
    () =>
      columnHelper.columns([
        columnHelper.accessor('merchant_order_ref', {
          header: 'شماره سفارش',
          cell: (info) => (
            <div className="flex items-center gap-1.5">
              <Link
                href={`/orders/${info.row.original.id}`}
                onClick={(e) => e.stopPropagation()}
                className="font-mono text-xs font-semibold text-primary hover:underline"
                dir="ltr"
              >
                {info.getValue()}
              </Link>
              <CopyButton
                value={info.row.original.id}
                label="کپی شناسه سفارش"
                toastMessage="شناسه سفارش کپی شد"
                size="icon"
                className="h-6 w-6"
              />
            </div>
          ),
        }),
        columnHelper.accessor('merchant_id', {
          header: 'فروشگاه',
          cell: (info) => (
            <span className="text-xs font-medium text-foreground">
              {merchantNameMap.get(info.getValue()) ?? `${info.getValue().slice(0, 8)}…`}
            </span>
          ),
        }),
        columnHelper.accessor('status', {
          header: 'وضعیت',
          cell: (info) => {
            const val = info.getValue();
            return (
              <Badge dot variant={STATUS_VARIANT[val] ?? 'secondary'}>
                {ORDER_STATUS_FA[val] ?? val}
              </Badge>
            );
          },
        }),
        columnHelper.accessor('total_amount_rial', {
          header: 'مبلغ پایه / نهایی',
          cell: (info) => {
            const base = formatTomanParts(info.row.original.base_amount_rial);
            const toman = formatTomanParts(info.getValue());
            return (
              <div className="tabular-nums">
                <div className="flex flex-wrap items-baseline gap-1.5">
                  <span className="font-bold text-foreground">{toman.tomanNumber} تومان</span>
                  {toman.remainderText && (
                    <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                      {toman.remainderText}
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  پایه: {base.tomanNumber} ت · کد +{toPersianDigits(info.row.original.code)}
                </p>
              </div>
            );
          },
        }),
        columnHelper.display({
          id: 'method',
          header: 'روش / کارت مقصد',
          cell: (info) => {
            const row = info.row.original;
            return (
              <div className="space-y-0.5 text-xs">
                <Badge variant="outline" className="text-[10px]">
                  {row.payment_method === 'crypto' ? 'رمزارز' : 'کارت‌به‌کارت'}
                </Badge>
                {row.card_number_masked && (
                  <p dir="ltr" className="font-mono text-[11px] text-muted-foreground tabular-nums">
                    {row.card_number_masked}
                  </p>
                )}
              </div>
            );
          },
        }),
        columnHelper.accessor('reserved_at', {
          header: 'زمان ایجاد (شمسی)',
          cell: (info) => (
            <span className="text-xs text-muted-foreground tabular-nums">
              {formatJalaliDateTime(info.getValue())}
            </span>
          ),
        }),
        columnHelper.accessor('paid_at', {
          header: 'زمان پرداخت',
          cell: (info) => (
            <span className="text-xs text-muted-foreground tabular-nums">
              {formatJalaliDateTime(info.getValue())}
            </span>
          ),
        }),
        columnHelper.display({
          id: 'actions',
          header: 'عملیات',
          cell: (info) => (
            <Link
              href={`/orders/${info.row.original.id}`}
              onClick={(e) => e.stopPropagation()}
              aria-label={`مشاهده سفارش ${info.row.original.merchant_order_ref}`}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-primary transition-colors hover:bg-primary/10"
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              <span>جزئیات</span>
            </Link>
          ),
        }),
      ]),
    [merchantNameMap],
  );

  const table = useTable({
    features,
    data: query.data?.items ?? [],
    columns,
    state: { sorting },
    onSortingChange: setSorting,
  });

  const rows = table.getRowModel().rows;
  const resetFilters = () => {
    setStatus('');
    setSearch('');
    setMinAmountRial('');
    setMaxAmountRial('');
    setCardId('');
    setFromJalali('');
    setToJalali('');
    setPage(1);
  };

  const activeFilterCount = [
    status,
    normalizedSearch,
    normalizedMin,
    normalizedMax,
    cardId,
    fromJalali || toJalali,
  ].filter(Boolean).length;

  return (
    <AdminShell
      title="سفارش‌های پرداخت"
      subtitle="جستجو، فیلتر تاریخ شمسی و مبلغ و بررسی کامل وضعیت تایید سفارش‌ها"
      actions={
        <div className="flex items-center gap-2">
          <div className="w-28">
            <Select
              aria-label="تعداد ردیف در صفحه"
              className="h-9 text-xs"
              value={limit}
              onChange={(e) => {
                setLimit(Number(e.target.value));
                setPage(1);
              }}
            >
              <option value={25}>{toPersianDigits(25)} ردیف</option>
              <option value={50}>{toPersianDigits(50)} ردیف</option>
              <option value={100}>{toPersianDigits(100)} ردیف</option>
            </Select>
          </div>
          {activeFilterCount > 0 && (
            <Button type="button" variant="outline" size="sm" onClick={resetFilters}>
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>بازنشانی فیلترها ({toPersianDigits(activeFilterCount)})</span>
            </Button>
          )}
        </div>
      }
    >
      <Card className="rounded-2xl">
        <CardContent className="pt-5">
          {/* Status Chips */}
          <div
            className="no-scrollbar mb-4 flex gap-1.5 overflow-x-auto pb-1 sm:flex-wrap"
            role="group"
            aria-label="فیلتر سریع وضعیت سفارش"
          >
            {STATUS_CHIPS.map((chip) => {
              const active = status === chip.value;
              return (
                <button
                  key={chip.value || 'all'}
                  type="button"
                  onClick={() => {
                    setStatus(chip.value);
                    setPage(1);
                  }}
                  className={cn(
                    'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    active
                      ? 'border-primary bg-primary text-primary-foreground shadow-sm'
                      : 'border-border/80 bg-muted/40 text-muted-foreground hover:bg-muted hover:text-foreground',
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      'h-1.5 w-1.5 rounded-full',
                      active ? 'bg-primary-foreground' : chip.dot,
                    )}
                  />
                  <span>{chip.label}</span>
                </button>
              );
            })}
          </div>

          {/* Filter Bar */}
          <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <Input
              aria-label="جستجو بر اساس شماره سفارش یا شناسه"
              placeholder="جستجو (شماره سفارش یا UUID)..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />

            <Select
              aria-label="فیلتر بر اساس کارت بانکی"
              value={cardId}
              onChange={(e) => {
                setCardId(e.target.value);
                setPage(1);
              }}
            >
              <option value="">همه کارت‌های بانکی</option>
              {(cardsQuery.data?.items ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.card_number_masked} ({c.bank_code})
                </option>
              ))}
            </Select>

            <Input
              dir={minAmountRial ? 'ltr' : 'rtl'}
              aria-label="حداقل مبلغ به ریال"
              placeholder="حداقل مبلغ (ریال)"
              value={minAmountRial}
              onChange={(e) => {
                setMinAmountRial(e.target.value);
                setPage(1);
              }}
              className="text-xs"
            />

            <Input
              dir={maxAmountRial ? 'ltr' : 'rtl'}
              aria-label="حداکثر مبلغ به ریال"
              placeholder="حداکثر مبلغ (ریال)"
              value={maxAmountRial}
              onChange={(e) => {
                setMaxAmountRial(e.target.value);
                setPage(1);
              }}
              className="text-xs"
            />

            <JalaliDateRangePicker
              fromJalali={fromJalali}
              toJalali={toJalali}
              onChange={({ from, to }) => {
                setFromJalali(from);
                setToJalali(to);
                setPage(1);
              }}
            />
          </div>

          {query.isLoading ? (
            <TableSkeleton rows={6} cols={7} />
          ) : query.isError ? (
            <QueryErrorBanner error={query.error} onRetry={() => void query.refetch()} />
          ) : rows.length === 0 ? (
            <EmptyState
              icon={ShoppingBag}
              title="اطلاعاتی برای این فیلتر پیدا نشد"
              description="فیلترهای فعال را تغییر دهید یا بازه زمانی دیگری انتخاب کنید."
              action={
                activeFilterCount > 0 ? (
                  <Button type="button" variant="outline" size="sm" onClick={resetFilters}>
                    نمایش همه سفارش‌ها
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <>
              {/* Mobile Stacked Cards */}
              <div className="grid gap-3 md:hidden">
                {rows.map((row) => {
                  const o = row.original;
                  const toman = formatTomanParts(o.total_amount_rial);
                  return (
                    <Link
                      key={o.id}
                      href={`/orders/${o.id}`}
                      className="block space-y-2.5 rounded-2xl border border-border/80 bg-card p-4 shadow-card transition-colors hover:border-primary/40"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <bdi dir="ltr" className="font-mono text-xs font-bold text-primary">
                          {o.merchant_order_ref}
                        </bdi>
                        <Badge dot variant={STATUS_VARIANT[o.status] ?? 'secondary'}>
                          {ORDER_STATUS_FA[o.status] ?? o.status}
                        </Badge>
                      </div>
                      <div className="flex items-baseline justify-between gap-2 tabular-nums">
                        <span className="text-base font-extrabold text-foreground">
                          {toman.tomanNumber} تومان
                        </span>
                        <span className="text-[11px] text-muted-foreground">
                          {formatRial(o.total_amount_rial)}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2 text-[11px] text-muted-foreground">
                        <span>{merchantNameMap.get(o.merchant_id) ?? 'فروشگاه'}</span>
                        <span dir="ltr" className="font-mono">
                          {o.payment_method === 'crypto' ? 'رمزارز' : (o.card_number_masked ?? 'کارت‌به‌کارت')}
                        </span>
                        <span className="tabular-nums">{formatJalaliDateTime(o.reserved_at)}</span>
                      </div>
                    </Link>
                  );
                })}
              </div>

              {/* Desktop Table */}
              <div className="hidden md:block">
                {rows.length > 100 ? (
                  <VirtualListContainer
                    items={rows.map((r) => r.original)}
                    estimateSize={60}
                    getKey={(item) => item.id}
                    renderItem={(item) => (
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() => router.push(`/orders/${item.id}`)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            router.push(`/orders/${item.id}`);
                          }
                        }}
                        className="flex cursor-pointer items-center justify-between border-b px-3 py-2.5 text-sm hover:bg-muted/40"
                      >
                        <span dir="ltr" className="font-mono text-xs font-semibold text-primary">
                          {item.merchant_order_ref}
                        </span>
                        <Badge dot variant={STATUS_VARIANT[item.status] ?? 'secondary'}>
                          {ORDER_STATUS_FA[item.status] ?? item.status}
                        </Badge>
                        <span className="font-semibold tabular-nums">
                          {formatTomanParts(item.total_amount_rial).tomanNumber} تومان
                        </span>
                        <span className="text-xs text-muted-foreground tabular-nums">
                          {formatJalaliDateTime(item.reserved_at)}
                        </span>
                      </div>
                    )}
                  />
                ) : (
                  <Table>
                    <TableHeader>
                      {table.getHeaderGroups().map((headerGroup) => (
                        <TableRow key={headerGroup.id}>
                          {headerGroup.headers.map((header) => (
                            <TableHead key={header.id}>
                              {header.isPlaceholder ? null : header.column.getCanSort() ? (
                                <button
                                  type="button"
                                  onClick={header.column.getToggleSortingHandler()}
                                  className="inline-flex items-center gap-1.5 rounded hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                >
                                  <table.FlexRender header={header} />
                                  <ArrowDownUp className="h-3 w-3 text-muted-foreground" aria-hidden="true" />
                                </button>
                              ) : (
                                <table.FlexRender header={header} />
                              )}
                            </TableHead>
                          ))}
                        </TableRow>
                      ))}
                    </TableHeader>
                    <TableBody>
                      {rows.map((row) => (
                        <TableRow
                          key={row.id}
                          tabIndex={0}
                          onClick={() => router.push(`/orders/${row.original.id}`)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              router.push(`/orders/${row.original.id}`);
                            }
                          }}
                          className="cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                        >
                          {row.getAllCells().map((cell) => (
                            <TableCell key={cell.id}>
                              <table.FlexRender cell={cell} />
                            </TableCell>
                          ))}
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </div>
            </>
          )}

          <PaginationControls
            page={page}
            limit={limit}
            total={query.data?.total ?? 0}
            onPageChange={setPage}
            csvUrl={buildBffCsvUrl('orders', {
              merchant_id: merchantId || undefined,
              status: status || undefined,
              search: normalizedSearch || undefined,
              min_amount_rial: normalizedMin || undefined,
              max_amount_rial: normalizedMax || undefined,
              card_id: cardId || undefined,
              from: fromIso,
              to: toIso,
            })}
          />
        </CardContent>
      </Card>
    </AdminShell>
  );
}

export function OrdersClient() {
  return (
    <React.Suspense
      fallback={
        <AdminShell title="سفارش‌های پرداخت">
          <TableSkeleton rows={6} cols={6} />
        </AdminShell>
      }
    >
      <OrdersContent />
    </React.Suspense>
  );
}
