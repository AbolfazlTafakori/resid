'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CreditCard,
  RefreshCw,
  Send,
  XCircle,
} from 'lucide-react';
import { useParams } from 'next/navigation';
import * as React from 'react';
import { toast } from 'sonner';
import { AdminShell } from '@/components/admin-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { CopyButton } from '@/components/ui/copy-button';
import { QueryErrorBanner, ReadOnlyRoleBanner } from '@/components/ui/query-state';
import { Skeleton } from '@/components/ui/skeleton';
import { formatAdminErrorFa, useAdminPermissions } from '@/lib/admin-auth';
import { bffFetch } from '@/lib/api-client';
import {
  cn,
  formatJalaliDateTime,
  formatRial,
  formatToman,
  formatTomanParts,
  INBOUND_STATUS_FA,
  ORDER_STATUS_FA,
  toPersianDigits,
  WEBHOOK_STATUS_FA,
} from '@/lib/format';

interface OrderDetailResponse {
  order: {
    id: string;
    merchant_id: string;
    merchant_order_ref: string;
    base_amount_rial: number;
    code: number;
    total_amount_rial: number;
    status: string;
    payment_method?: string;
    crypto_deposit_id?: string;
    metadata?: {crypto?:{asset:string;network:string;amount:string;txid:string}};
    card_number_masked?: string;
    sheba?: string;
    owner_name?: string;
    reserved_at: string;
    expires_at: string;
    cooldown_until: string;
    paid_at: string | null;
  };
  timeline: Array<{ type: string; at: string; detail: Record<string, unknown> }>;
  inbound_messages: Array<{
    id: string;
    source: string;
    sender: string;
    body: string;
    bank_ts: string;
    received_at: string;
    match_status: string;
    parsed: unknown;
  }>;
  webhook_deliveries: Array<{
    id: string;
    event: string;
    status: string;
    attempts: number;
    response_code: number | null;
    last_error: string | null;
    sent_at: string | null;
    created_at: string;
  }>;
}

const TIMELINE_LABELS: Record<string, string> = {
  reserved: 'رزرو مبلغ یکتا',
  matched: 'تطبیق با پیام بانکی',
  paid: 'تایید و پرداخت موفق',
  webhook_sent: 'ارسال وب‌هوک به فروشگاه',
  expired: 'انقضای مهلت پرداخت',
  cooling: 'ورود به دوره انتظار (کول‌داون)',
  cancelled: 'لغو سفارش',
};

export default function OrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const qc = useQueryClient();
  const [confirmCancelOpen, setConfirmCancelOpen] = React.useState(false);
  const [expandedDeliveries, setExpandedDeliveries] = React.useState<Record<string, boolean>>({});

  const detailQuery = useQuery({
    queryKey: ['order-detail', id],
    queryFn: () => bffFetch<OrderDetailResponse>(`orders/${id}`),
  });

  const orderMerchantId = detailQuery.data?.order.merchant_id;
  const { canOperate, isSupportOnly } = useAdminPermissions(orderMerchantId);

  const replayMutation = useMutation({
    mutationFn: (deliveryId: string) =>
      bffFetch(`webhooks/${deliveryId}/replay`, { method: 'POST' }),
    onSuccess: () => {
      toast.success('ارسال مجدد وب‌هوک در صف قرار گرفت');
      void qc.invalidateQueries({ queryKey: ['order-detail', id] });
    },
    onError: (err) => toast.error(formatAdminErrorFa(err)),
  });

  const cancelMutation = useMutation({
    mutationFn: () => bffFetch(`orders/${id}/cancel`, { method: 'POST' }),
    onSuccess: () => {
      toast.success('سفارش با موفقیت لغو شد');
      setConfirmCancelOpen(false);
      void qc.invalidateQueries({ queryKey: ['order-detail', id] });
      void qc.invalidateQueries({ queryKey: ['orders'] });
    },
    onError: (err) => toast.error(formatAdminErrorFa(err)),
  });

  const confirmReviewMutation = useMutation({
    mutationFn: () => bffFetch(`orders/${id}/confirm-review`, { method: 'POST' }),
    onSuccess: () => {
      toast.success('سفارش بررسی‌شده تایید نهایی شد و وب‌هوک پرداخت ارسال می‌شود');
      void qc.invalidateQueries({ queryKey: ['order-detail', id] });
      void qc.invalidateQueries({ queryKey: ['orders'] });
    },
    onError: (err) => toast.error(formatAdminErrorFa(err)),
  });

  const data = detailQuery.data;
  const o = data?.order;

  const fiveSteps = React.useMemo(() => {
    if (!data) return [];
    const order = data.order;
    const matchedEvt = data.timeline.find((t) => t.type === 'matched');
    const webhookEvt = data.webhook_deliveries[0];
    const terminalType =
      order.status === 'cancelled' ||
      order.status === 'expired' ||
      order.status === 'cooling' ||
      order.status === 'reversed'
        ? order.status
        : null;
    return [
      {
        key: 'reserved',
        title: '1. رزرو مبلغ یکتا',
        done: true,
        at: order.reserved_at,
        detail: `${formatToman(order.total_amount_rial)} (کد +${toPersianDigits(order.code)})`,
      },
      {
        key: 'inbound',
        title: '2. دریافت پیامک / اعلان بانکی',
        done: Boolean(data.inbound_messages.length > 0 || matchedEvt),
        at: data.inbound_messages[0]?.received_at ?? matchedEvt?.at ?? null,
        detail: data.inbound_messages[0]?.sender ?? 'در انتظار دریافت پیام از دستگاه رله',
      },
      {
        key: 'paid',
        title: '3. تایید و ثبت پرداخت',
        done: order.status === 'paid' && Boolean(order.paid_at),
        at: order.paid_at,
        detail: order.paid_at ? 'پرداخت با موفقیت تایید شد' : 'تایید نشده',
      },
      {
        key: 'webhook',
        title: '4. تحویل وب‌هوک به فروشگاه',
        done: webhookEvt?.status === 'sent',
        at: webhookEvt?.sent_at ?? null,
        detail: webhookEvt
          ? `${WEBHOOK_STATUS_FA[webhookEvt.status] ?? webhookEvt.status} (کد HTTP: ${webhookEvt.response_code ? toPersianDigits(webhookEvt.response_code) : '—'})`
          : 'در انتظار رویداد نهایی',
      },
      {
        key: 'lifecycle',
        title: '5. مهلت اعتبار و کول‌داون',
        done: Boolean(terminalType || order.status === 'paid'),
        at: terminalType ? order.expires_at : order.cooldown_until,
        detail: terminalType
          ? (TIMELINE_LABELS[terminalType] ?? terminalType)
          : `انقضا: ${formatJalaliDateTime(order.expires_at)}`,
      },
    ];
  }, [data]);

  return (
    <AdminShell
      title={o ? `جزئیات سفارش ${o.merchant_order_ref}` : 'جزئیات سفارش'}
      actions={
        o && (
          <div className="flex flex-wrap items-center gap-2">
            <CopyButton
              value={o.id}
              label="کپی شناسه سفارش"
              toastMessage="شناسه سفارش کپی شد"
              variant="outline"
              showText
            />
            <CopyButton
              value={String(o.total_amount_rial)}
              label="کپی مبلغ (ریال)"
              toastMessage="مبلغ نهایی به ریال کپی شد"
              variant="outline"
              showText
            />
            {o.status === 'paid_review' && canOperate && (
              <Button
                type="button"
                size="sm"
                disabled={confirmReviewMutation.isPending}
                onClick={() => confirmReviewMutation.mutate()}
              >
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>تایید نهایی پرداخت (بررسی دستی)</span>
              </Button>
            )}
            {o.status === 'pending' && canOperate && (
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={() => setConfirmCancelOpen(true)}
              >
                <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                <span>لغو سفارش</span>
              </Button>
            )}
          </div>
        )
      }
    >
      {isSupportOnly && <ReadOnlyRoleBanner />}
      {detailQuery.isError && (
        <QueryErrorBanner
          error={detailQuery.error}
          onRetry={() => void detailQuery.refetch()}
          className="mb-6"
        />
      )}
      {detailQuery.isLoading ? (
        <div className="grid gap-6 lg:grid-cols-3">
          <Skeleton className="h-64 w-full" />
          <Skeleton className="h-64 w-full lg:col-span-2" />
        </div>
      ) : (
        o && (
          <div className="space-y-6">
            {/* 5-Step Progress Stepper */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle>چرخه‌عمر سفارش (5 مرحله)</CardTitle>
              </CardHeader>
              <CardContent>
                <ol className="grid gap-3 md:grid-cols-5">
                  {fiveSteps.map((step, idx) => (
                    <li
                      key={step.key}
                      className={cn(
                        'relative flex flex-col justify-between rounded-xl border p-3.5 text-xs transition-colors',
                        step.done
                          ? 'border-emerald-300/90 bg-emerald-50/70 dark:border-emerald-800/70 dark:bg-emerald-950/30'
                          : 'border-border/75 bg-muted/25',
                      )}
                    >
                      <div>
                        <div className="flex items-center gap-2 font-semibold text-foreground">
                          <span
                            className={cn(
                              'flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold',
                              step.done
                                ? 'bg-emerald-600 text-white'
                                : 'bg-muted text-muted-foreground',
                            )}
                          >
                            {step.done ? (
                              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            ) : (
                              toPersianDigits(idx + 1)
                            )}
                          </span>
                          <span className="leading-snug">{step.title.replace(/^\d+\.\s*/, '')}</span>
                        </div>
                        <p className="mt-2 leading-relaxed text-muted-foreground">{step.detail}</p>
                      </div>
                      <p className="mt-2.5 border-t border-border/50 pt-2 text-[11px] text-muted-foreground tabular-nums">
                        {step.at ? formatJalaliDateTime(step.at) : '—'}
                      </p>
                    </li>
                  ))}
                </ol>
              </CardContent>
            </Card>

            <div className="grid gap-6 lg:grid-cols-3">
              {/* Payment Summary Card */}
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2">
                    <CreditCard className="h-4 w-4 text-primary" aria-hidden="true" />
                    <span>اطلاعات پرداخت و کارت</span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">وضعیت:</span>
                    <Badge
                      dot
                      variant={
                        o.status === 'paid'
                          ? 'success'
                          : o.status === 'pending' || o.status === 'paid_review'
                            ? 'warning'
                            : 'destructive'
                      }
                    >
                      {ORDER_STATUS_FA[o.status] ?? o.status}
                    </Badge>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">مبلغ پایه:</span>
                    <span className="font-medium tabular-nums">{formatToman(o.base_amount_rial)}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">کد یکتا:</span>
                    <span className="font-semibold text-foreground tabular-nums">
                      +{toPersianDigits(o.code)} ریال
                    </span>
                  </div>

                  {(() => {
                    const totalParts = formatTomanParts(o.total_amount_rial);
                    return (
                      <div className="rounded-xl border border-primary/25 bg-primary/5 p-3.5">
                        <div className="text-[11px] font-medium text-muted-foreground">
                          مبلغ نهایی قابل واریز
                        </div>
                        <div className="mt-1 flex flex-wrap items-baseline justify-between gap-2 tabular-nums">
                          <div className="flex items-baseline gap-1.5">
                            <span className="text-xl font-extrabold text-primary">
                              {totalParts.tomanNumber}
                            </span>
                            <span className="text-xs font-semibold text-foreground">تومان</span>
                            {totalParts.remainderText && (
                              <span className="rounded bg-background/80 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                                {totalParts.remainderText}
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] text-muted-foreground">
                            {formatRial(o.total_amount_rial)}
                          </span>
                        </div>
                      </div>
                    );
                  })()}

                  {o.payment_method==='crypto' && o.metadata?.crypto ? (
                    <div className="space-y-2 rounded-xl border bg-muted/30 p-3">
                      <strong>پرداخت رمزارزی</strong>
                      <p dir="ltr">{o.metadata.crypto.amount} {o.metadata.crypto.asset} · {o.metadata.crypto.network}</p>
                      <p className="break-all font-mono text-xs" dir="ltr">TXID {o.metadata.crypto.txid}</p>
                      <p className="break-all text-xs">شناسه واریز <bdi>{o.crypto_deposit_id}</bdi></p>
                    </div>
                  ) : (
                  <div className="space-y-2 rounded-xl border border-border/75 bg-muted/30 p-3">
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">کارت مقصد:</span>
                      <span dir="ltr" className="font-mono font-semibold text-foreground">
                        {o.card_number_masked ?? '—'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">دارنده کارت:</span>
                      <span className="font-medium text-foreground">{o.owner_name ?? '—'}</span>
                    </div>
                    {o.sheba && (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-muted-foreground">شبا:</span>
                        <div className="flex min-w-0 items-center gap-1">
                          <span dir="ltr" className="truncate font-mono text-[11px] text-foreground">
                            {o.sheba}
                          </span>
                          <CopyButton
                            value={o.sheba}
                            label="کپی شبا"
                            toastMessage="شماره شبا کپی شد"
                            size="icon"
                            className="h-6 w-6"
                          />
                        </div>
                      </div>
                    )}
                    <div className="flex items-center justify-between border-t border-border/50 pt-2">
                      <span className="text-muted-foreground">انقضای رزرو:</span>
                      <span className="tabular-nums">{formatJalaliDateTime(o.expires_at)}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">پایان کول‌داون:</span>
                      <span className="tabular-nums">{formatJalaliDateTime(o.cooldown_until)}</span>
                    </div>
                  </div>)}
                </CardContent>
              </Card>

              {/* Expandable Webhook Attempts + Raw Inbound Messages */}
              <div className="space-y-6 lg:col-span-2">
                <Card>
                  <CardHeader>
                    <CardTitle>تلاش‌های ارسال وب‌هوک</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2.5 text-sm">
                    {data.webhook_deliveries.length === 0 ? (
                      <p className="text-xs text-muted-foreground">
                        هنوز وب‌هوکی برای این سفارش ایجاد نشده است.
                      </p>
                    ) : (
                      data.webhook_deliveries.map((d) => {
                        const isOpen = Boolean(expandedDeliveries[d.id]);
                        return (
                          <div key={d.id} className="rounded-lg border p-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <Badge variant={d.status === 'sent' ? 'success' : d.status === 'failed' ? 'destructive' : 'warning'}>
                                  {WEBHOOK_STATUS_FA[d.status] ?? d.status}
                                </Badge>
                                <span dir="ltr" className="font-mono text-xs font-semibold">
                                  {d.event}
                                </span>
                                <span className="text-xs text-muted-foreground tabular-nums">
                                  ({toPersianDigits(d.attempts)} تلاش · HTTP {d.response_code ? toPersianDigits(d.response_code) : '—'})
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={() =>
                                    setExpandedDeliveries((prev) => ({
                                      ...prev,
                                      [d.id]: !prev[d.id],
                                    }))
                                  }
                                >
                                  {isOpen ? (
                                    <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                                  ) : (
                                    <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                                  )}
                                  <span>جزئیات</span>
                                </Button>
                                {canOperate && (
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    disabled={replayMutation.isPending}
                                    onClick={() => replayMutation.mutate(d.id)}
                                  >
                                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                                    <span>ارسال مجدد</span>
                                  </Button>
                                )}
                              </div>
                            </div>

                            {isOpen && (
                              <div className="mt-3 space-y-1.5 border-t pt-2.5 text-xs">
                                <div className="flex justify-between">
                                  <span className="text-muted-foreground">شناسه تحویل:</span>
                                  <span dir="ltr" className="font-mono">{d.id}</span>
                                </div>
                                <div className="flex justify-between">
                                  <span className="text-muted-foreground">زمان ارسال موفق:</span>
                                  <span className="tabular-nums">{formatJalaliDateTime(d.sent_at)}</span>
                                </div>
                                {d.last_error && (
                                  <div className="rounded bg-destructive/10 p-2 font-mono text-destructive" dir="ltr">
                                    {d.last_error}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>پیامک / اعلان بانکی تطبیق‌یافته</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {data.inbound_messages.length === 0 ? (
                      <p className="text-xs text-muted-foreground">
                        هیچ پیام بانکی به این سفارش متصل نشده است.
                      </p>
                    ) : (
                      data.inbound_messages.map((m) => (
                        <div key={m.id} className="grid gap-3 rounded-lg border p-3 md:grid-cols-2">
                          <div>
                            <div className="mb-2 flex items-center justify-between text-xs">
                              <Badge variant="outline">
                                <Send className="h-3 w-3" aria-hidden="true" />
                                <span>{m.source === 'sms' ? 'پیامک' : 'اعلان اپ'} · {m.sender}</span>
                              </Badge>
                              <span className="text-muted-foreground">
                                {INBOUND_STATUS_FA[m.match_status] ?? m.match_status}
                              </span>
                            </div>
                            <pre className="whitespace-pre-wrap rounded-md bg-muted p-2.5 font-sans text-xs leading-relaxed">
                              {m.body}
                            </pre>
                          </div>
                          <div>
                            <p className="mb-2 text-xs font-medium text-muted-foreground">
                              خروجی استخراج‌شده توسط سرور (JSON)
                            </p>
                            <pre dir="ltr" className="max-h-48 overflow-auto rounded-md bg-muted p-2.5 font-mono text-[11px]">
                              {JSON.stringify(m.parsed, null, 2)}
                            </pre>
                          </div>
                        </div>
                      ))
                    )}
                  </CardContent>
                </Card>
              </div>
            </div>
          </div>
        )
      )}

      <ConfirmDialog
        open={confirmCancelOpen}
        onOpenChange={setConfirmCancelOpen}
        title="لغو سفارش در انتظار"
        description={`آیا از لغو سفارش «${o?.merchant_order_ref ?? ''}» مطمئن هستید؟ مبلغ رزروشده بلافاصله آزاد می‌شود و دیگر نمی‌توان آن را با پیامک تطبیق داد.`}
        confirmLabel="بله، سفارش لغو شود"
        loading={cancelMutation.isPending}
        onConfirm={() => void cancelMutation.mutateAsync()}
      />
    </AdminShell>
  );
}
