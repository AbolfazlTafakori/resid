'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Ban, CheckCircle2, Inbox, Keyboard, MessageSquare } from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { AdminShell } from '@/components/admin-shell';
import { useMerchantScope } from '@/components/merchant-scope';
import { PaginationControls } from '@/components/pagination-controls';
import { type CandidateOrder, CandidateOrderPicker } from '@/components/transaction-candidates';
import { FailureNotice, FailureReasonText } from '@/components/transaction-failure';
import { TransactionKindBadge } from '@/components/transaction-kind-badge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { CopyButton } from '@/components/ui/copy-button';
import { EmptyState } from '@/components/ui/empty-state';
import { Input, Label } from '@/components/ui/input';
import { QueryErrorBanner, ReadOnlyRoleBanner } from '@/components/ui/query-state';
import { Skeleton } from '@/components/ui/skeleton';
import { VirtualListContainer } from '@/components/ui/virtual-table-wrapper';
import { formatAdminErrorFa, ROLE_LABELS_FA, useAdminPermissions } from '@/lib/admin-auth';
import { bffFetch, buildBffCsvUrl } from '@/lib/api-client';
import {
  buildConfirmDescriptionFa,
  cn,
  preselectedOrderId,
  formatJalaliDateTime,
  formatRelativeTimeFa,
  formatRial,
  formatToman,
  formatTomanParts,
  INBOUND_STATUS_FA,
  isConfirmableOrderStatus,
  confirmRiskReason,
  isSpoofRiskReason,
  normalizeInputDigits,
  toPersianDigits,
} from '@/lib/format';

interface UnmatchedItem {
  id: string;
  merchant_id: string;
  source: 'sms' | 'notification';
  sender: string;
  body: string;
  bank_ts: string;
  received_at: string;
  parsed: {
    amountRial?: number;
    bankCode?: string;
    cardLast4?: string;
    accountNumber?: string;
    reference?: string;
    transactionKind?: string;
  } | null;
  match_status: string;
  failure_reason: string | null;
  candidate_orders?: CandidateOrder[];
}

export default function UnmatchedPage() {
  const qc = useQueryClient();
  const { merchantId } = useMerchantScope();
  const { canOperate, role, meQuery } = useAdminPermissions(merchantId || undefined);
  const [page, setPage] = React.useState(1);
  const [includeInvalid, setIncludeInvalid] = React.useState(true);
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [orderIdInput, setOrderIdInput] = React.useState('');
  const [ignoreReason, setIgnoreReason] = React.useState('');
  const [confirmOpen, setConfirmOpen] = React.useState(false);

  const query = useQuery({
    queryKey: ['unmatched', merchantId, page, includeInvalid],
    queryFn: () => {
      const qs = new URLSearchParams({
        page: String(page),
        limit: '25',
        include_invalid: includeInvalid ? 'true' : 'false',
      });
      if (merchantId) qs.set('merchant_id', merchantId);
      return bffFetch<{ items: UnmatchedItem[]; total: number }>(`unmatched?${qs.toString()}`);
    },
  });

  const items = React.useMemo(() => query.data?.items ?? [], [query.data?.items]);

  React.useEffect(() => {
    if (items.length === 0) {
      setSelectedId(null);
      return;
    }
    if (!selectedId || !items.some((i) => i.id === selectedId)) {
      const first = items[0];
      if (first) {
        setSelectedId(first.id);
        setOrderIdInput(preselectedOrderId(first.candidate_orders));
      }
    }
  }, [items, selectedId]);

  const selected = items.find((i) => i.id === selectedId) ?? null;
  const targetOrder = selected?.candidate_orders?.find((c) => c.id === orderIdInput.trim());
  const canConfirm = Boolean(orderIdInput.trim()) && isConfirmableOrderStatus(targetOrder?.status);

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || items.length === 0) return;

      const idx = items.findIndex((i) => i.id === selectedId);
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        const next = items[Math.min(items.length - 1, idx < 0 ? 0 : idx + 1)];
        if (next) {
          setSelectedId(next.id);
          setOrderIdInput(preselectedOrderId(next.candidate_orders));
          setIgnoreReason('');
        }
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        const prev = items[Math.max(0, idx <= 0 ? 0 : idx - 1)];
        if (prev) {
          setSelectedId(prev.id);
          setOrderIdInput(preselectedOrderId(prev.candidate_orders));
          setIgnoreReason('');
        }
      } else if (e.key === 'Enter' && selected && canConfirm && canOperate) {
        e.preventDefault();
        setConfirmOpen(true);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [items, selectedId, selected, canConfirm, canOperate]);

  const confirmMutation = useMutation({
    mutationFn: () =>
      bffFetch(`unmatched/${selected?.id ?? ''}/confirm`, {
        method: 'POST',
        body: JSON.stringify({ order_id: normalizeInputDigits(orderIdInput).trim() }),
      }),
    onSuccess: () => {
      toast.success('پرداخت با موفقیت به سفارش متصل و تایید شد');
      setConfirmOpen(false);
      setOrderIdInput('');
      void qc.invalidateQueries({ queryKey: ['unmatched'] });
      void qc.invalidateQueries({ queryKey: ['orders'] });
    },
    onError: (err) => toast.error(formatAdminErrorFa(err)),
  });

  const ignoreMutation = useMutation({
    mutationFn: (id: string) =>
      bffFetch(`unmatched/${id}/ignore`, {
        method: 'POST',
        body: JSON.stringify({
          ...(ignoreReason.trim() ? { reason: ignoreReason.trim() } : {}),
        }),
      }),
    onSuccess: () => {
      toast.success('پیام با موفقیت نادیده گرفته شد');
      setIgnoreReason('');
      void qc.invalidateQueries({ queryKey: ['unmatched'] });
      void qc.invalidateQueries({ queryKey: ['orders'] });
    },
    onError: (err) => toast.error(formatAdminErrorFa(err)),
  });

  const paidReviewQuery = useQuery({
    queryKey: ['orders', 'paid_review', merchantId],
    queryFn: () => {
      const qs = new URLSearchParams({ status: 'paid_review', page: '1', limit: '25' });
      if (merchantId) qs.set('merchant_id', merchantId);
      return bffFetch<{
        items: Array<{
          id: string;
          merchant_order_ref: string;
          total_amount_rial: number;
          escalated_at?: string | null;
        }>;
      }>(`orders?${qs.toString()}`);
    },
  });

  const confirmReviewMutation = useMutation({
    mutationFn: (orderId: string) => bffFetch(`orders/${orderId}/confirm-review`, { method: 'POST' }),
    onSuccess: () => {
      toast.success('سفارش تایید نهایی شد و وب‌هوک پرداخت ارسال می‌شود');
      void qc.invalidateQueries({ queryKey: ['orders'] });
      void qc.invalidateQueries({ queryKey: ['unmatched'] });
    },
    onError: (err) => toast.error(formatAdminErrorFa(err)),
  });

  const paidReviewOrders = paidReviewQuery.data?.items ?? [];

  return (
    <AdminShell
      title="صف پیام‌های تطبیق‌نشده (مغایرت‌ها)"
      subtitle="بررسی دستی پیامک‌ها و اعلان‌های بانکی و اتصال به سفارش منتظر پرداخت"
      actions={
        <div className="flex flex-wrap items-center gap-2">
          {canOperate && (
            <div className="hidden items-center gap-1.5 rounded-md border bg-card px-2.5 py-1 text-[11px] text-muted-foreground sm:flex">
              <Keyboard className="h-3.5 w-3.5" aria-hidden="true" />
              <span>جابه جایی با ↑ / ↓ · تایید با Enter</span>
            </div>
          )}
          <Button
            type="button"
            variant={includeInvalid ? 'default' : 'outline'}
            size="sm"
            onClick={() => {
              setIncludeInvalid((prev) => !prev);
              setPage(1);
            }}
          >
            {includeInvalid ? 'نمایش: تطبیق‌نشده + نامعتبر' : 'فقط تطبیق‌نشده‌ها'}
          </Button>
        </div>
      }
    >
      {!canOperate && !meQuery.isLoading ? (
        <ReadOnlyRoleBanner roleLabel={role ? ROLE_LABELS_FA[role] : undefined} />
      ) : null}
      {paidReviewOrders.length > 0 && (
        <Card className="mb-6 border-amber-300 bg-amber-50/50 dark:border-amber-800 dark:bg-amber-950/30">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-amber-950 dark:text-amber-200">
              سفارش‌های نیازمند بررسی سقف مبلغ ({toPersianDigits(paidReviewOrders.length)})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {paidReviewOrders.map((o) => (
              <div
                key={o.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border bg-card p-2.5 text-xs"
              >
                <div className="flex flex-wrap items-center gap-3">
                  <span dir="ltr" className="font-mono font-semibold">{o.merchant_order_ref}</span>
                  <span className="tabular-nums font-medium">{formatToman(o.total_amount_rial)}</span>
                  {o.escalated_at && <Badge variant="warning">ارجاع‌شده توسط پذیرنده</Badge>}
                </div>
                {canOperate && (
                  <Button
                    type="button"
                    size="sm"
                    disabled={confirmReviewMutation.isPending}
                    onClick={() => confirmReviewMutation.mutate(o.id)}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>تایید نهایی پرداخت</span>
                  </Button>
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {query.isLoading ? (
        <div className="grid gap-6 lg:grid-cols-12">
          <Skeleton className="h-96 lg:col-span-5" />
          <Skeleton className="h-96 lg:col-span-7" />
        </div>
      ) : query.isError ? (
        <QueryErrorBanner
          error={query.error}
          title="دریافت صف مغایرت‌ها انجام نشد."
          onRetry={() => void query.refetch()}
        />
      ) : items.length === 0 ? (
        <Card>
          <CardContent className="pt-6">
            <EmptyState
              icon={Inbox}
              title="صف مغایرت‌ها خالی است"
              description="تمام پیامک‌ها و اعلان‌های دریافتی یا به‌صورت خودکار تطبیق یافته‌اند یا بررسی شده‌اند."
            />
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Split Queue List */}
          <Card className="lg:col-span-5">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center justify-between text-sm">
                <span>پیام‌های در صف ({toPersianDigits(query.data?.total ?? 0)})</span>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <VirtualListContainer
                items={items}
                estimateSize={96}
                getKey={(item) => item.id}
                className="space-y-2"
                renderItem={(item) => {
                  const active = item.id === selected?.id;
                  return (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedId(item.id);
                        setOrderIdInput(preselectedOrderId(item.candidate_orders));
                        setIgnoreReason('');
                      }}
                      className={cn(
                        'w-full rounded-xl border p-3.5 text-start transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                        active
                          ? 'border-primary bg-primary/8 shadow-sm ring-1 ring-primary/20'
                          : 'border-border/75 bg-card hover:border-border hover:bg-muted/40',
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <Badge variant={item.match_status === 'invalid' ? 'destructive' : 'warning'}>
                            {INBOUND_STATUS_FA[item.match_status] ?? item.match_status}
                          </Badge>
                          <span dir="ltr" className="font-mono text-xs text-muted-foreground">
                            {item.sender}
                          </span>
                        </div>
                        <span className="text-[11px] text-muted-foreground tabular-nums">
                          {formatRelativeTimeFa(item.received_at)}
                        </span>
                      </div>
                      <p className="mt-2 line-clamp-2 text-xs text-foreground">{item.body}</p>
                      <TransactionKindBadge kind={item.parsed?.transactionKind} className="mt-2" />
                      {isSpoofRiskReason(item.failure_reason) && (
                        <FailureReasonText reason={item.failure_reason} />
                      )}
                      <div className="mt-2 flex items-center justify-between text-[11px]">
                        <span className="font-semibold text-primary tabular-nums">
                          {item.parsed?.amountRial ? formatToman(item.parsed.amountRial) : 'مبلغ استخراج نشد'}
                        </span>
                        {(item.candidate_orders?.length ?? 0) > 0 && (
                          <Badge variant="info" className="text-[10px]">
                            {toPersianDigits(item.candidate_orders?.length ?? 0)} سفارش پیشنهادی
                          </Badge>
                        )}
                      </div>
                    </button>
                  );
                }}
              />
              <PaginationControls
                page={page}
                limit={25}
                total={query.data?.total ?? 0}
                onPageChange={setPage}
                csvUrl={buildBffCsvUrl('unmatched', {
                  merchant_id: merchantId || undefined,
                  include_invalid: includeInvalid ? 'true' : 'false',
                })}
              />
            </CardContent>
          </Card>

          {/* Inspection & Action Pane */}
          <Card className="lg:col-span-7">
            {selected ? (
              <>
                <CardHeader className="border-b pb-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <MessageSquare className="h-4 w-4 text-primary" aria-hidden="true" />
                      <CardTitle>جزئیات پیام بانکی و تطبیق دستی</CardTitle>
                      <TransactionKindBadge kind={selected.parsed?.transactionKind} />
                    </div>
                    <CopyButton
                      value={selected.id}
                      label="کپی شناسه پیام"
                      toastMessage="شناسه پیام کپی شد"
                      variant="outline"
                      showText
                    />
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2 text-xs text-muted-foreground">
                    <span>فرستنده: <strong dir="ltr" className="font-mono text-foreground">{selected.sender}</strong></span>
                    <span>·</span>
                    <span>منبع: {selected.source === 'sms' ? 'پیامک' : 'اعلان اپ'}</span>
                    <span>·</span>
                    <span className="tabular-nums">زمان بانک: {formatJalaliDateTime(selected.bank_ts)}</span>
                  </div>
                </CardHeader>

                <CardContent className="space-y-5 pt-5">
                  <FailureNotice reason={selected.failure_reason} />

                  <div className="grid gap-4 md:grid-cols-2">
                    <div>
                      <p className="mb-1.5 text-xs font-medium text-muted-foreground">متن خام دریافتی</p>
                      <pre className="whitespace-pre-wrap rounded-xl border border-border/75 bg-muted/40 p-3.5 font-sans text-xs leading-relaxed">
                        {selected.body}
                      </pre>
                    </div>
                    <div>
                      <p className="mb-1.5 text-xs font-medium text-muted-foreground">اطلاعات استخراج‌شده</p>
                      <div className="space-y-2.5 rounded-xl border border-border/75 bg-muted/40 p-3.5 text-xs">
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-muted-foreground">مبلغ:</span>
                          {selected.parsed?.amountRial ? (
                            <div className="text-end tabular-nums">
                              <div className="font-bold text-primary">
                                {formatTomanParts(selected.parsed.amountRial).tomanNumber} تومان
                                {formatTomanParts(selected.parsed.amountRial).remainderText
                                  ? ` (${formatTomanParts(selected.parsed.amountRial).remainderText})`
                                  : ''}
                              </div>
                              <div className="text-[11px] text-muted-foreground">
                                {formatRial(selected.parsed.amountRial)}
                              </div>
                            </div>
                          ) : (
                            <span>—</span>
                          )}
                        </div>
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">بانک:</span>
                          <span dir="ltr" className="font-mono font-medium">{selected.parsed?.bankCode ?? '—'}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">4 رقم کارت:</span>
                          <span dir="ltr" className="font-mono font-medium">{selected.parsed?.cardLast4 ?? '—'}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">شماره حساب:</span>
                          <span dir="ltr" className="font-mono font-medium">{selected.parsed?.accountNumber ?? '—'}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">پیگیری:</span>
                          <span dir="ltr" className="font-mono font-medium">{selected.parsed?.reference ?? '—'}</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <CandidateOrderPicker
                    candidates={selected.candidate_orders}
                    selectedId={orderIdInput}
                    onSelect={setOrderIdInput}
                  />

                  {canOperate ? (
                    <>
                      {/* Confirm Form */}
                      <div className="space-y-3 rounded-xl border p-4">
                        <Label htmlFor="unmatched-order-id">شناسه سفارش مقصد (Order UUID)</Label>
                        <div className="flex flex-wrap gap-2">
                          <Input
                            id="unmatched-order-id"
                            dir="ltr"
                            className="flex-1 font-mono text-xs"
                            placeholder="00000000-0000-0000-0000-000000000000"
                            value={orderIdInput}
                            onChange={(e) => setOrderIdInput(e.target.value)}
                          />
                          <Button
                            type="button"
                            disabled={!canConfirm || confirmMutation.isPending}
                            onClick={() => setConfirmOpen(true)}
                          >
                            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                            <span>تایید و تطبیق دستی</span>
                          </Button>
                        </div>
                      </div>

                      {/* Ignore with Reason */}
                      <div className="space-y-2 rounded-xl border border-dashed p-4">
                        <Label htmlFor="ignore-reason" className="text-xs text-muted-foreground">
                          نادیده‌گرفتن پیام (اختیاری: ثبت علت برای گزارش ممیزی)
                        </Label>
                        <div className="flex flex-wrap gap-2">
                          <Input
                            id="ignore-reason"
                            placeholder="مثلاً: پیام تکراری، تراکنش شخصی یا برداشت..."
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
                      </div>
                    </>
                  ) : (
                    <div className="rounded-xl border border-border/70 bg-muted/35 p-3.5 text-xs text-muted-foreground">
                      نقش پشتیبانی امکان اتصال دستی یا نادیده‌گرفتن پیام بانکی را ندارد.
                    </div>
                  )}
                </CardContent>
              </>
            ) : (
              <CardContent className="pt-8">
                <p className="text-center text-sm text-muted-foreground">
                  یک پیام را از لیست انتخاب کنید.
                </p>
              </CardContent>
            )}
          </Card>
        </div>
      )}

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        destructive={isSpoofRiskReason(confirmRiskReason(selected))}
        title="تایید دستی پرداخت"
        description={buildConfirmDescriptionFa(
          `آیا مطمئن هستید که این پیام بانکی مربوط به سفارش «${orderIdInput.trim()}» است؟ وضعیت سفارش به پرداخت‌شده تغییر کرده و وب‌هوک برای فروشگاه ارسال می‌شود.`,
          confirmRiskReason(selected),
        )}
        confirmLabel="بله، تایید پرداخت"
        loading={confirmMutation.isPending}
        onConfirm={() => void confirmMutation.mutateAsync()}
      />
    </AdminShell>
  );
}
