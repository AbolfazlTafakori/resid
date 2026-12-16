'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Download,
  Flag,
  RefreshCw,
  ShoppingBag,
  XCircle,
} from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { MerchantShell } from '@/components/merchant-shell';
import { PaginationControls } from '@/components/pagination-controls';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { CopyButton } from '@/components/ui/copy-button';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { TableSkeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { buildMerchantCsvUrl, merchantBffFetch } from '@/lib/api-client';
import {
  cn,
  formatJalaliDateTime,
  formatRial,
  formatTomanParts,
  ORDER_STATUS_FA,
  toPersianDigits,
} from '@/lib/format';

interface PortalOrder {
  id: string;
  merchant_order_ref: string;
  base_amount_rial: number;
  code: number;
  total_amount_rial: number;
  fee_rial?: number;
  net_rial?: number;
  status: string;
  card_number_masked?: string;
  reserved_at: string;
  expires_at: string;
  paid_at: string | null;
  escalated_at?: string | null;
}

interface OrderDetailResponse {
  order: PortalOrder & { sheba?: string; owner_name?: string };
  timeline: Array<{ type: string; at: string }>;
  inbound_messages: Array<{ id: string; sender: string; body: string; received_at: string }>;
  webhook_deliveries: Array<{ id: string; event: string; status: string; attempts: number }>;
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

const STATUS_BADGE: Record<string, 'success' | 'warning' | 'destructive' | 'secondary' | 'info'> = {
  paid: 'success',
  pending: 'info',
  paid_review: 'warning',
  cooling: 'secondary',
  expired: 'secondary',
  cancelled: 'destructive',
  reversed: 'destructive',
};

export default function MerchantOrdersPage() {
  const qc = useQueryClient();
  const [page, setPage] = React.useState(1);
  const [status, setStatus] = React.useState('');
  const [search, setSearch] = React.useState('');
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [cancelOpen, setCancelOpen] = React.useState(false);

  const ordersQuery = useQuery({
    queryKey: ['merchant-portal', 'orders', page, status, search],
    queryFn: () => {
      const qs = new URLSearchParams({ page: String(page), limit: '25' });
      if (status) qs.set('status', status);
      if (search.trim()) qs.set('search', search.trim());
      return merchantBffFetch<{ items: PortalOrder[]; total: number }>(`orders?${qs.toString()}`);
    },
  });

  const detailQuery = useQuery({
    queryKey: ['merchant-portal', 'order-detail', selectedId],
    queryFn: () => merchantBffFetch<OrderDetailResponse>(`orders/${selectedId ?? ''}`),
    enabled: Boolean(selectedId),
  });

  const actionMutation = useMutation({
    mutationFn: ({ orderId, action }: { orderId: string; action: string }) =>
      merchantBffFetch(`orders/${orderId}/${action}`, { method: 'POST' }),
    onSuccess: (_res, vars) => {
      const msg: Record<string, string> = {
        cancel: 'سفارش لغو شد',
        'confirm-review': 'پرداخت تایید نهایی شد',
        'escalate-review': 'سفارش به اپراتور کل ارجاع داده شد',
        'replay-webhook': 'ارسال مجدد وب‌هوک در صف قرار گرفت',
      };
      toast.success(msg[vars.action] ?? 'عملیات انجام شد');
      setCancelOpen(false);
      void qc.invalidateQueries({ queryKey: ['merchant-portal', 'orders'] });
      void qc.invalidateQueries({ queryKey: ['merchant-portal', 'order-detail', vars.orderId] });
    },
    onError: (err) => toast.error(err.message),
  });

  const items = ordersQuery.data?.items ?? [];
  const detail = detailQuery.data;
  const csvUrl = buildMerchantCsvUrl('orders', {
    status: status || undefined,
    search: search.trim() || undefined,
  });

  return (
    <MerchantShell
      title="سفارش‌ها و پرداخت‌ها"
      subtitle="مشاهده سفارش‌ها، تایید پرداخت‌های بالای سقف، کارمزد گزارشی و خالص دریافتی"
      actions={
        <Button asChild variant="outline" size="sm">
          <a href={csvUrl} download>
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>خروجی CSV</span>
          </a>
        </Button>
      }
    >
      <Card className="mb-6">
        <CardContent className="space-y-4 pt-5">
          <div className="flex flex-wrap gap-1.5">
            {STATUS_CHIPS.map((c) => (
              <button
                key={c.value || 'all'}
                type="button"
                onClick={() => {
                  setStatus(c.value);
                  setPage(1);
                }}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-all',
                  status === c.value
                    ? 'border-primary bg-primary text-primary-foreground shadow-sm'
                    : 'border-border/80 bg-muted/40 text-muted-foreground hover:bg-muted hover:text-foreground',
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    'h-1.5 w-1.5 rounded-full',
                    status === c.value ? 'bg-primary-foreground' : c.dot,
                  )}
                />
                <span>{c.label}</span>
              </button>
            ))}
          </div>
          <Input
            placeholder="جستجو با شناسه سفارش فروشگاه یا مبلغ (ریال)..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="max-w-md text-xs"
          />
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className={selectedId ? 'lg:col-span-7' : 'lg:col-span-12'}>
          <CardContent className="pt-5">
            {ordersQuery.isLoading ? (
              <TableSkeleton rows={6} cols={6} />
            ) : items.length === 0 ? (
              <EmptyState
                icon={ShoppingBag}
                title="سفارشی یافت نشد"
                description="هنوز سفارشی با این فیلتر برای فروشگاه شما ثبت نشده است."
              />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>شناسه فروشگاه</TableHead>
                    <TableHead>مبلغ نهایی</TableHead>
                    <TableHead>کارمزد / خالص</TableHead>
                    <TableHead>وضعیت</TableHead>
                    <TableHead>زمان رزرو</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((o) => (
                    <TableRow
                      key={o.id}
                      onClick={() => setSelectedId(o.id)}
                      className={cn(
                        'cursor-pointer',
                        selectedId === o.id && 'bg-accent/50',
                      )}
                    >
                      <TableCell dir="ltr" className="font-mono text-xs font-semibold">
                        {o.merchant_order_ref}
                      </TableCell>
                      <TableCell className="tabular-nums text-xs">
                        {(() => {
                          const toman = formatTomanParts(o.total_amount_rial);
                          return (
                            <>
                              <div className="flex flex-wrap items-baseline gap-1">
                                <span className="font-bold text-foreground">{toman.tomanNumber} تومان</span>
                                {toman.remainderText && (
                                  <span className="rounded bg-muted px-1 py-0.5 text-[10px] text-muted-foreground">
                                    {toman.remainderText}
                                  </span>
                                )}
                              </div>
                              <div className="mt-0.5 text-[11px] text-muted-foreground">
                                {formatRial(o.total_amount_rial)} (+{toPersianDigits(o.code)})
                              </div>
                            </>
                          );
                        })()}
                      </TableCell>
                      <TableCell className="tabular-nums text-xs">
                        {o.fee_rial !== undefined && o.net_rial !== undefined ? (
                          <div>
                            <div className="font-semibold text-emerald-700 dark:text-emerald-400">
                              خالص: {formatRial(o.net_rial)}
                            </div>
                            <div className="text-[11px] text-muted-foreground">
                              کارمزد: {formatRial(o.fee_rial)}
                            </div>
                          </div>
                        ) : (
                          '—'
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge dot variant={STATUS_BADGE[o.status] ?? 'outline'}>
                          {ORDER_STATUS_FA[o.status] ?? o.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground tabular-nums">
                        {formatJalaliDateTime(o.reserved_at)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
            <PaginationControls
              page={page}
              limit={25}
              total={ordersQuery.data?.total ?? 0}
              onPageChange={setPage}
              csvUrl={csvUrl}
            />
          </CardContent>
        </Card>

        {selectedId && (
          <Card className="lg:col-span-5">
            <CardHeader className="flex flex-row items-center justify-between pb-3">
              <CardTitle className="text-base">جزئیات سفارش</CardTitle>
              <Button type="button" variant="ghost" size="sm" onClick={() => setSelectedId(null)}>
                بستن
              </Button>
            </CardHeader>
            <CardContent className="space-y-4 text-xs">
              {detailQuery.isLoading || !detail ? (
                <TableSkeleton rows={3} cols={2} />
              ) : (
                <>
                  <div className="space-y-2.5 rounded-xl border border-border/75 bg-muted/35 p-3.5">
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">شناسه یکتا:</span>
                      <CopyButton
                        value={detail.order.id}
                        label="کپی شناسه"
                        toastMessage="شناسه سفارش کپی شد"
                        showText
                      />
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">وضعیت:</span>
                      <Badge dot variant={STATUS_BADGE[detail.order.status] ?? 'outline'}>
                        {ORDER_STATUS_FA[detail.order.status] ?? detail.order.status}
                      </Badge>
                    </div>
                    <div className="flex justify-between tabular-nums">
                      <span className="text-muted-foreground">مبلغ پایه / نهایی:</span>
                      <span className="font-medium text-foreground">
                        {formatRial(detail.order.base_amount_rial)} / {formatRial(detail.order.total_amount_rial)}
                      </span>
                    </div>
                    {detail.order.card_number_masked && (
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">کارت مقصد:</span>
                        <span dir="ltr" className="font-mono font-medium">{detail.order.card_number_masked}</span>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {detail.order.status === 'pending' && (
                      <Button
                        type="button"
                        size="sm"
                        variant="destructive"
                        onClick={() => setCancelOpen(true)}
                      >
                        <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>لغو سفارش</span>
                      </Button>
                    )}
                    {detail.order.status === 'paid_review' && (
                      <>
                        <Button
                          type="button"
                          size="sm"
                          disabled={actionMutation.isPending}
                          onClick={() =>
                            actionMutation.mutate({
                              orderId: detail.order.id,
                              action: 'confirm-review',
                            })
                          }
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>تایید پرداخت</span>
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={actionMutation.isPending}
                          onClick={() =>
                            actionMutation.mutate({
                              orderId: detail.order.id,
                              action: 'escalate-review',
                            })
                          }
                        >
                          <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>ارجاع به ادمین کل</span>
                        </Button>
                      </>
                    )}
                    {detail.order.status === 'paid' && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={actionMutation.isPending}
                        onClick={() =>
                          actionMutation.mutate({
                            orderId: detail.order.id,
                            action: 'replay-webhook',
                          })
                        }
                      >
                        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>ارسال مجدد وب‌هوک</span>
                      </Button>
                    )}
                  </div>

                  <div>
                    <div className="mb-1.5 font-semibold">تایم‌لاین ({toPersianDigits(detail.timeline.length)})</div>
                    <div className="space-y-1.5">
                      {detail.timeline.map((t, i) => (
                        <div key={`${t.type}-${i}`} className="flex justify-between rounded border px-2.5 py-1.5">
                          <span dir="ltr" className="font-mono">{t.type}</span>
                          <span className="text-muted-foreground tabular-nums">
                            {formatJalaliDateTime(t.at)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        )}
      </div>

      <ConfirmDialog
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        title="لغو سفارش"
        description="آیا از لغو این سفارش در انتظار پرداخت اطمینان دارید؟ مبلغ رزروشده وارد دوره کول‌داون می‌شود."
        confirmLabel="بله، سفارش لغو شود"
        loading={actionMutation.isPending}
        onConfirm={() => {
          if (selectedId) {
            return void actionMutation.mutateAsync({ orderId: selectedId, action: 'cancel' });
          }
        }}
      />
    </MerchantShell>
  );
}
