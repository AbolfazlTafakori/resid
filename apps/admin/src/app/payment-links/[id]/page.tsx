'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FlaskConical, RefreshCw, XCircle } from 'lucide-react';
import Link from 'next/link';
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { formatAdminErrorFa, ROLE_LABELS_FA, useAdminPermissions } from '@/lib/admin-auth';
import { bffFetch } from '@/lib/api-client';
import {
  BANK_LABELS_FA,
  formatJalaliDateTime,
  formatRial,
  formatTomanParts,
  ORDER_STATUS_FA,
  toPersianDigits,
  WEBHOOK_STATUS_FA,
} from '@/lib/format';

interface PaymentLinkDetailResponse {
  payment_link: {
    id: string;
    order_id: string;
    merchant_name: string;
    order_ref: string;
    customer_ref: string | null;
    callback_url: string | null;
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
  };
  order_status: string;
  simulate_payment_enabled: boolean;
  events: Array<{
    id: string;
    event: string;
    payload: Record<string, unknown>;
    created_at: string;
  }>;
  webhook_deliveries: Array<{
    id: string;
    event_id: string | null;
    target_url: string | null;
    event: string;
    status: 'pending' | 'sent' | 'failed';
    attempts: number;
    response_code: number | null;
    last_error: string | null;
    sent_at: string | null;
    created_at: string;
  }>;
}

export default function PaymentLinkDetailPage() {
  const { id } = useParams<{ id: string }>();
  const qc = useQueryClient();
  const { canOperate, role, meQuery } = useAdminPermissions();
  const [simulateOpen, setSimulateOpen] = React.useState(false);
  const [cancelOpen, setCancelOpen] = React.useState(false);

  const detailQuery = useQuery({
    queryKey: ['admin-payment-link-detail', id],
    queryFn: () => bffFetch<PaymentLinkDetailResponse>(`payment-links/${encodeURIComponent(id)}`),
  });

  const simulateMutation = useMutation({
    mutationFn: () => bffFetch(`payment-links/${encodeURIComponent(id)}/simulate`, { method: 'POST' }),
    onSuccess: () => {
      toast.success('پیامک واریز شبیه‌سازی شد و از مسیر عادی پردازش گردید');
      setSimulateOpen(false);
      void qc.invalidateQueries({ queryKey: ['admin-payment-link-detail', id] });
    },
    onError: (err) => toast.error(formatAdminErrorFa(err)),
  });

  const cancelMutation = useMutation({
    mutationFn: () => bffFetch(`payment-links/${encodeURIComponent(id)}/cancel`, { method: 'POST' }),
    onSuccess: () => {
      toast.success('لینک پرداخت لغو شد');
      setCancelOpen(false);
      void qc.invalidateQueries({ queryKey: ['admin-payment-link-detail', id] });
    },
    onError: (err) => toast.error(formatAdminErrorFa(err)),
  });

  const replayEventMutation = useMutation({
    mutationFn: (eventId: string) => bffFetch(`events/${eventId}/replay`, { method: 'POST' }),
    onSuccess: () => {
      toast.success('ارسال مجدد رویداد در صف قرار گرفت');
      void qc.invalidateQueries({ queryKey: ['admin-payment-link-detail', id] });
    },
    onError: (err) => toast.error(formatAdminErrorFa(err)),
  });

  const replayDeliveryMutation = useMutation({
    mutationFn: (delId: string) => bffFetch(`webhooks/${delId}/replay`, { method: 'POST' }),
    onSuccess: () => {
      toast.success('ارسال مجدد وب‌هوک در صف قرار گرفت');
      void qc.invalidateQueries({ queryKey: ['admin-payment-link-detail', id] });
    },
    onError: (err) => toast.error(formatAdminErrorFa(err)),
  });

  const d = detailQuery.data;
  const pl = d?.payment_link;

  return (
    <AdminShell
      title="جزئیات لینک پرداخت"
      subtitle={pl ? `${pl.order_ref} • ${pl.merchant_name}` : 'در حال بارگذاری...'}
      actions={
        pl ? (
          <div className="flex flex-wrap gap-2">
            {canOperate && d.simulate_payment_enabled && pl.status === 'pending' && (
              <Button variant="outline" size="sm" onClick={() => setSimulateOpen(true)}>
                <FlaskConical className="h-4 w-4 text-amber-600" />
                <span>شبیه‌سازی پرداخت (تست)</span>
              </Button>
            )}
            {canOperate && pl.status === 'pending' && (
              <Button variant="destructive" size="sm" onClick={() => setCancelOpen(true)}>
                <XCircle className="h-4 w-4" />
                <span>لغو لینک</span>
              </Button>
            )}
            <Button variant="outline" size="sm" asChild>
              <Link href={`/orders/${pl.order_id}`}>سفارش متناظر</Link>
            </Button>
          </div>
        ) : undefined
      }
    >
      {!canOperate && !meQuery.isLoading ? (
        <ReadOnlyRoleBanner roleLabel={role ? ROLE_LABELS_FA[role] : undefined} />
      ) : null}
      {detailQuery.error ? (
        <QueryErrorBanner
          error={detailQuery.error}
          onRetry={() => void detailQuery.refetch()}
        />
      ) : detailQuery.isLoading || !pl ? (
        <Skeleton className="h-64 w-full" />
      ) : (
        <div className="space-y-6">
          <Card>
            <CardContent className="grid gap-4 pt-5 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-border/70 bg-muted/25 p-3.5">
                <div className="text-xs text-muted-foreground">وضعیت لینک</div>
                <div className="mt-2">
                  <Badge
                    dot
                    variant={
                      pl.status === 'paid'
                        ? 'success'
                        : pl.status === 'pending'
                          ? 'warning'
                          : 'secondary'
                    }
                  >
                    {ORDER_STATUS_FA[pl.status] ?? pl.status}
                  </Badge>
                </div>
              </div>
              <div className="rounded-xl border border-border/70 bg-muted/25 p-3.5">
                <div className="text-xs text-muted-foreground">مبلغ نهایی</div>
                {(() => {
                  const toman = formatTomanParts(pl.total_amount_rial);
                  return (
                    <>
                      <div className="mt-1.5 flex items-baseline gap-1.5 tabular-nums">
                        <span className="text-lg font-extrabold text-foreground">{toman.tomanNumber} تومان</span>
                        {toman.remainderText && (
                          <span className="rounded bg-muted px-1 py-0.5 text-[10px] text-muted-foreground">
                            {toman.remainderText}
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-[11px] text-muted-foreground tabular-nums">
                        {formatRial(pl.total_amount_rial)} (+{toPersianDigits(pl.code)} کد یکتا)
                      </div>
                    </>
                  );
                })()}
              </div>
              <div className="rounded-xl border border-border/70 bg-muted/25 p-3.5">
                <div className="text-xs text-muted-foreground">کارت مقصد</div>
                <div dir="ltr" className="mt-1.5 text-end font-mono text-xs font-semibold">
                  {pl.card_number_masked}
                </div>
                <div className="mt-0.5 text-[11px] text-muted-foreground">
                  {BANK_LABELS_FA[pl.bank_code] ?? pl.bank_code}
                </div>
              </div>
              <div className="rounded-xl border border-border/70 bg-muted/25 p-3.5">
                <div className="text-xs text-muted-foreground">شناسه عمومی</div>
                <div className="mt-1.5 flex items-center gap-1">
                  <code dir="ltr" className="truncate font-mono text-xs font-medium">
                    {pl.id}
                  </code>
                  <CopyButton
                    value={pl.id}
                    label="کپی شناسه"
                    toastMessage="شناسه لینک کپی شد"
                    size="icon"
                    className="h-6 w-6"
                  />
                </div>
                <div className="mt-0.5 text-[11px] text-muted-foreground tabular-nums">
                  انقضا: {formatJalaliDateTime(pl.expires_at)}
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>تاریخچه رویدادهای Outbox ({toPersianDigits(d.events.length)})</CardTitle>
            </CardHeader>
            <CardContent>
              {d.events.length === 0 ? (
                <p className="text-xs text-muted-foreground">رویدادی ثبت نشده است.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>زمان</TableHead>
                      <TableHead>رویداد</TableHead>
                      <TableHead>شناسه رویداد</TableHead>
                      <TableHead>عملیات</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {d.events.map((ev) => (
                      <TableRow key={ev.id}>
                        <TableCell className="text-xs tabular-nums">{formatJalaliDateTime(ev.created_at)}</TableCell>
                        <TableCell dir="ltr" className="text-end font-mono text-xs font-semibold">{ev.event}</TableCell>
                        <TableCell dir="ltr" className="text-end font-mono text-xs">{ev.id}</TableCell>
                        <TableCell>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => replayEventMutation.mutate(ev.id)}
                            disabled={replayEventMutation.isPending}
                          >
                            <RefreshCw className="h-3.5 w-3.5" />
                            <span>ارسال مجدد</span>
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>ارسال‌های وب‌هوک ({toPersianDigits(d.webhook_deliveries.length)})</CardTitle>
            </CardHeader>
            <CardContent>
              {d.webhook_deliveries.length === 0 ? (
                <p className="text-xs text-muted-foreground">ارسال وب‌هوکی ثبت نشده است.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>رویداد</TableHead>
                      <TableHead>آدرس مقصد</TableHead>
                      <TableHead>وضعیت</TableHead>
                      <TableHead>تلاش</TableHead>
                      <TableHead>کد پاسخ</TableHead>
                      <TableHead>عملیات</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {d.webhook_deliveries.map((del) => (
                      <TableRow key={del.id}>
                        <TableCell dir="ltr" className="text-end font-mono text-xs">{del.event}</TableCell>
                        <TableCell dir="ltr" className="text-end font-mono text-xs">{del.target_url ?? '—'}</TableCell>
                        <TableCell>
                          <Badge variant={del.status === 'sent' ? 'success' : del.status === 'failed' ? 'destructive' : 'warning'}>
                            {WEBHOOK_STATUS_FA[del.status] ?? del.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="tabular-nums text-xs">{toPersianDigits(del.attempts)}</TableCell>
                        <TableCell dir="ltr" className="text-end font-mono text-xs">{del.response_code ?? '—'}</TableCell>
                        <TableCell>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => replayDeliveryMutation.mutate(del.id)}
                            disabled={replayDeliveryMutation.isPending}
                          >
                            <RefreshCw className="h-3.5 w-3.5" />
                            <span>ارسال مجدد</span>
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      <ConfirmDialog
        open={simulateOpen}
        onOpenChange={setSimulateOpen}
        title="شبیه‌سازی پرداخت آزمایشی"
        description="یک پیامک بانکی هم‌مبلغ از مسیر کامل ingest وارد سیستم می‌شود تا وضعیت لینک پرداخت‌شده و وب‌هوک‌ها با امضای واقعی ارسال گردند. این عملیات در گزارش ممیزی ثبت می‌شود."
        confirmLabel="اجرای شبیه‌سازی پرداخت"
        loading={simulateMutation.isPending}
        onConfirm={() => void simulateMutation.mutateAsync()}
      />

      <ConfirmDialog
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        title="لغو لینک پرداخت"
        description="آیا از لغو این لینک پرداخت مطمئن هستید؟"
        confirmLabel="بله، لغو شود"
        loading={cancelMutation.isPending}
        onConfirm={() => void cancelMutation.mutateAsync()}
      />
    </AdminShell>
  );
}
