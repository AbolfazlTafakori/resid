'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Ban, CheckCircle2, Flag, Inbox } from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { MerchantShell } from '@/components/merchant-shell';
import { PaginationControls } from '@/components/pagination-controls';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Input, Label } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { merchantBffFetch } from '@/lib/api-client';
import {
  cn,
  formatFailureReasonFa,
  formatJalaliDateTime,
  formatRial,
  formatToman,
  normalizeInputDigits,
  toPersianDigits,
} from '@/lib/format';

interface UnmatchedItem {
  id: string;
  source: 'sms' | 'notification';
  sender: string;
  body: string;
  received_at: string;
  parsed: { amountRial?: number; bankCode?: string; cardLast4?: string; reference?: string } | null;
  failure_reason: string | null;
  candidate_orders?: Array<{ id: string; merchant_order_ref: string; total_amount_rial: number }>;
}

interface PaidReviewOrder {
  id: string;
  merchant_order_ref: string;
  total_amount_rial: number;
  escalated_at?: string | null;
}

export default function MerchantUnmatchedPage() {
  const qc = useQueryClient();
  const [page, setPage] = React.useState(1);
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [orderIdInput, setOrderIdInput] = React.useState('');
  const [ignoreReason, setIgnoreReason] = React.useState('');
  const [confirmOpen, setConfirmOpen] = React.useState(false);

  const query = useQuery({
    queryKey: ['merchant-portal', 'unmatched', page],
    queryFn: () =>
      merchantBffFetch<{
        items: UnmatchedItem[];
        total: number;
        paid_review_orders: PaidReviewOrder[];
      }>(`unmatched?page=${page}&limit=25`),
  });

  const items = React.useMemo(() => query.data?.items ?? [], [query.data?.items]);
  const reviewOrders = query.data?.paid_review_orders ?? [];

  React.useEffect(() => {
    if (items.length === 0) {
      setSelectedId(null);
      return;
    }
    if (!selectedId || !items.some((i) => i.id === selectedId)) {
      const first = items[0];
      if (first) {
        setSelectedId(first.id);
        setOrderIdInput(first.candidate_orders?.[0]?.id ?? '');
      }
    }
  }, [items, selectedId]);

  const selected = items.find((i) => i.id === selectedId) ?? null;

  const confirmMutation = useMutation({
    mutationFn: () =>
      merchantBffFetch(`unmatched/${selected?.id ?? ''}/confirm`, {
        method: 'POST',
        body: JSON.stringify({ order_id: normalizeInputDigits(orderIdInput).trim() }),
      }),
    onSuccess: () => {
      toast.success('پیام به سفارش متصل و تایید شد');
      setConfirmOpen(false);
      void qc.invalidateQueries({ queryKey: ['merchant-portal', 'unmatched'] });
    },
    onError: (err) => toast.error(err.message),
  });

  const ignoreMutation = useMutation({
    mutationFn: (id: string) =>
      merchantBffFetch(`unmatched/${id}/ignore`, {
        method: 'POST',
        body: JSON.stringify(ignoreReason.trim() ? { reason: ignoreReason.trim() } : {}),
      }),
    onSuccess: () => {
      toast.success('پیام نادیده گرفته شد');
      setIgnoreReason('');
      void qc.invalidateQueries({ queryKey: ['merchant-portal', 'unmatched'] });
    },
    onError: (err) => toast.error(err.message),
  });

  const reviewAction = useMutation({
    mutationFn: ({ orderId, action }: { orderId: string; action: 'confirm-review' | 'escalate-review' }) =>
      merchantBffFetch(`orders/${orderId}/${action}`, { method: 'POST' }),
    onSuccess: (_r, vars) => {
      toast.success(
        vars.action === 'confirm-review'
          ? 'سفارش تایید نهایی شد و وب‌هوک ارسال می‌شود'
          : 'به اپراتور کل ارجاع شد',
      );
      void qc.invalidateQueries({ queryKey: ['merchant-portal', 'unmatched'] });
      void qc.invalidateQueries({ queryKey: ['merchant-portal', 'orders'] });
    },
    onError: (err) => toast.error(err.message),
  });

  return (
    <MerchantShell
      title="مغایرت‌ها و بررسی دستی"
      subtitle="تطبیق دستی پیام‌های بانکی با سفارش‌ها و تایید مبالغ بالاتر از سقف خودکار"
    >
      {reviewOrders.length > 0 && (
        <Card className="mb-6 border-amber-300 bg-amber-50/50 dark:border-amber-800 dark:bg-amber-950/30">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-amber-950 dark:text-amber-200">
              پرداخت‌های منتظر تایید سقف مبلغ ({toPersianDigits(reviewOrders.length)})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {reviewOrders.map((o) => (
              <div
                key={o.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border bg-card p-3 text-xs"
              >
                <div className="flex flex-wrap items-center gap-3">
                  <span dir="ltr" className="font-mono font-semibold">{o.merchant_order_ref}</span>
                  <span className="font-semibold tabular-nums">{formatToman(o.total_amount_rial)}</span>
                  {o.escalated_at && <Badge variant="warning">ارجاع‌شده</Badge>}
                </div>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    disabled={reviewAction.isPending}
                    onClick={() => reviewAction.mutate({ orderId: o.id, action: 'confirm-review' })}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>تایید و ارسال وب‌هوک</span>
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={reviewAction.isPending}
                    onClick={() => reviewAction.mutate({ orderId: o.id, action: 'escalate-review' })}
                  >
                    <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>ارجاع به ادمین کل</span>
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {query.isLoading ? (
        <div className="grid gap-6 lg:grid-cols-12">
          <Skeleton className="h-80 lg:col-span-5" />
          <Skeleton className="h-80 lg:col-span-7" />
        </div>
      ) : items.length === 0 ? (
        <Card>
          <CardContent className="pt-6">
            <EmptyState
              icon={Inbox}
              title="پیام تطبیق‌نشده‌ای وجود ندارد"
              description="تمام پیامک‌های دریافتی فروشگاه به‌صورت خودکار تطبیق داده شده‌اند."
            />
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="lg:col-span-5">
            <CardContent className="space-y-2 pt-5">
              {items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(item.id);
                    setOrderIdInput(item.candidate_orders?.[0]?.id ?? '');
                  }}
                  className={cn(
                    'w-full rounded-xl border p-3.5 text-right text-xs transition-all',
                    selectedId === item.id
                      ? 'border-primary bg-primary/8 shadow-sm ring-1 ring-primary/20'
                      : 'border-border/75 hover:bg-muted/50',
                  )}
                >
                  <div className="flex justify-between font-medium">
                    <span dir="ltr" className="font-mono">{item.sender}</span>
                    <span className="text-muted-foreground tabular-nums">
                      {formatJalaliDateTime(item.received_at)}
                    </span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-muted-foreground">{item.body}</p>
                </button>
              ))}
              <PaginationControls
                page={page}
                limit={25}
                total={query.data?.total ?? 0}
                onPageChange={setPage}
              />
            </CardContent>
          </Card>

          <Card className="lg:col-span-7">
            <CardContent className="space-y-4 pt-5 text-xs">
              {selected ? (
                <>
                  {selected.failure_reason && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300/80 bg-amber-50 p-3 text-xs text-amber-950 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-200">
                      <span>{formatFailureReasonFa(selected.failure_reason)}</span>
                      <code dir="ltr" className="rounded bg-black/5 px-1.5 py-0.5 font-mono text-[10px] dark:bg-white/10">
                        {selected.failure_reason}
                      </code>
                    </div>
                  )}
                  <pre className="whitespace-pre-wrap rounded-xl border border-border/75 bg-muted/40 p-3.5 font-sans leading-relaxed">
                    {selected.body}
                  </pre>
                  {selected.parsed?.amountRial && (
                    <div className="font-semibold text-primary tabular-nums">
                      مبلغ: {formatToman(selected.parsed.amountRial)} ({formatRial(selected.parsed.amountRial)})
                    </div>
                  )}
                  {(selected.candidate_orders?.length ?? 0) > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {selected.candidate_orders?.map((c) => (
                        <Button
                          key={c.id}
                          type="button"
                          size="sm"
                          variant={orderIdInput === c.id ? 'default' : 'outline'}
                          onClick={() => setOrderIdInput(c.id)}
                        >
                          {c.merchant_order_ref} ({formatToman(c.total_amount_rial)})
                        </Button>
                      ))}
                    </div>
                  )}
                  <div className="space-y-2 rounded-lg border p-3">
                    <Label htmlFor="m-unm-oid">شناسه سفارش مقصد (Order UUID)</Label>
                    <div className="flex flex-wrap gap-2">
                      <Input
                        id="m-unm-oid"
                        dir="ltr"
                        className="flex-1 font-mono text-xs"
                        value={orderIdInput}
                        onChange={(e) => setOrderIdInput(e.target.value)}
                      />
                      <Button
                        type="button"
                        disabled={!orderIdInput.trim() || confirmMutation.isPending}
                        onClick={() => setConfirmOpen(true)}
                      >
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        <span>تطبیق دستی</span>
                      </Button>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2 rounded-lg border border-dashed p-3">
                    <Input
                      placeholder="علت نادیده‌گرفتن (اختیاری)..."
                      value={ignoreReason}
                      onChange={(e) => setIgnoreReason(e.target.value)}
                      className="flex-1 text-xs"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      disabled={ignoreMutation.isPending}
                      onClick={() => ignoreMutation.mutate(selected.id)}
                    >
                      <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>نادیده‌گرفتن</span>
                    </Button>
                  </div>
                </>
              ) : (
                <p className="text-muted-foreground">یک مورد را انتخاب کنید.</p>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        destructive={false}
        title="تایید دستی تطبیق پرداخت"
        description={`آیا این پیام بانکی مربوط به سفارش ${orderIdInput.trim()} است؟`}
        confirmLabel="بله، تایید شود"
        loading={confirmMutation.isPending}
        onConfirm={() => void confirmMutation.mutateAsync()}
      />
    </MerchantShell>
  );
}
