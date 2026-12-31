'use client';

import { PAYMENT_LINK_EVENTS } from '@resid/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, RefreshCw, Send, Trash2, Webhook } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import * as React from 'react';
import { toast } from 'sonner';
import { AdminShell } from '@/components/admin-shell';
import { useMerchantScope } from '@/components/merchant-scope';
import { PaginationControls } from '@/components/pagination-controls';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { CopyButton } from '@/components/ui/copy-button';
import { EmptyState } from '@/components/ui/empty-state';
import { Input, Label, Select } from '@/components/ui/input';
import { QueryErrorBanner, ReadOnlyRoleBanner } from '@/components/ui/query-state';
import { Skeleton, TableSkeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { formatAdminErrorFa, ROLE_LABELS_FA, useAdminPermissions } from '@/lib/admin-auth';
import { bffFetch, buildBffCsvUrl } from '@/lib/api-client';
import { cn, formatJalaliDateTime, toPersianDigits, WEBHOOK_STATUS_FA } from '@/lib/format';

interface WebhookEndpointItem {
  id: string;
  merchant_id: string;
  url: string;
  events: string[];
  description: string | null;
  active: boolean;
  created_at: string;
}

interface DeliveryItem {
  id: string;
  event: string;
  target_url: string | null;
  status: 'pending' | 'sent' | 'failed';
  attempts: number;
  response_code: number | null;
  last_error: string | null;
  sent_at: string | null;
  created_at: string;
}

function WebhooksContent() {
  const searchParams = useSearchParams();
  const initialStatus = searchParams.get('status') ?? '';
  const { merchantId } = useMerchantScope();
  const { canOperate, role, meQuery } = useAdminPermissions(merchantId || undefined);
  const qc = useQueryClient();
  const [url, setUrl] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [selectedEvents, setSelectedEvents] = React.useState<string[]>([]);
  const [revealedSecret, setRevealedSecret] = React.useState<string | null>(null);
  const [secretAck, setSecretAck] = React.useState(false);
  const [page, setPage] = React.useState(1);
  const [statusFilter, setStatusFilter] = React.useState(initialStatus);
  const [deleteTarget, setDeleteTarget] = React.useState<WebhookEndpointItem | null>(null);
  const [replayTarget, setReplayTarget] = React.useState<DeliveryItem | null>(null);

  React.useEffect(() => {
    setStatusFilter(searchParams.get('status') ?? '');
    setPage(1);
  }, [searchParams]);

  const endpointsQuery = useQuery({
    queryKey: ['admin-webhook-endpoints', merchantId],
    queryFn: () => {
      const qs = merchantId ? `?merchant_id=${encodeURIComponent(merchantId)}` : '';
      return bffFetch<{ items: WebhookEndpointItem[] }>(`webhook-endpoints${qs}`);
    },
  });

  const deliveriesQuery = useQuery({
    queryKey: ['admin-webhooks-deliveries', merchantId, page, statusFilter],
    queryFn: () => {
      const qs = new URLSearchParams({ page: String(page), limit: '25' });
      if (merchantId) qs.set('merchant_id', merchantId);
      if (statusFilter) qs.set('status', statusFilter);
      return bffFetch<{ items: DeliveryItem[]; total: number }>(`webhooks?${qs.toString()}`);
    },
  });

  const createEndpointMutation = useMutation({
    mutationFn: () =>
      bffFetch<{ secret: string }>('webhook-endpoints', {
        method: 'POST',
        body: JSON.stringify({
          ...(merchantId ? { merchant_id: merchantId } : {}),
          url: url.trim(),
          description: description.trim() || undefined,
          events: selectedEvents,
          active: true,
        }),
      }),
    onSuccess: (res) => {
      toast.success('نقطه پایانی وب‌هوک ایجاد شد');
      setRevealedSecret(res.secret);
      setSecretAck(false);
      setUrl('');
      setDescription('');
      setSelectedEvents([]);
      void qc.invalidateQueries({ queryKey: ['admin-webhook-endpoints'] });
    },
    onError: (err) => toast.error(formatAdminErrorFa(err)),
  });

  const toggleEndpointMutation = useMutation({
    mutationFn: (ep: WebhookEndpointItem) =>
      bffFetch(`webhook-endpoints/${ep.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ active: !ep.active }),
      }),
    onSuccess: () => {
      toast.success('وضعیت وب‌هوک تغییر کرد');
      void qc.invalidateQueries({ queryKey: ['admin-webhook-endpoints'] });
    },
    onError: (err) => toast.error(formatAdminErrorFa(err)),
  });

  const testEndpointMutation = useMutation({
    mutationFn: (id: string) => bffFetch(`webhook-endpoints/${id}/test`, { method: 'POST' }),
    onSuccess: () => {
      toast.success('رویداد آزمایشی webhook.test در صف ارسال قرار گرفت');
      void qc.invalidateQueries({ queryKey: ['admin-webhooks-deliveries'] });
    },
    onError: (err) => toast.error(formatAdminErrorFa(err)),
  });

  const deleteEndpointMutation = useMutation({
    mutationFn: (id: string) => bffFetch(`webhook-endpoints/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success('وب‌هوک حذف شد');
      setDeleteTarget(null);
      void qc.invalidateQueries({ queryKey: ['admin-webhook-endpoints'] });
    },
    onError: (err) => toast.error(formatAdminErrorFa(err)),
  });

  const replayDeliveryMutation = useMutation({
    mutationFn: (id: string) => bffFetch(`webhooks/${id}/replay`, { method: 'POST' }),
    onSuccess: () => {
      toast.success('ارسال مجدد وب‌هوک زمان‌بندی شد');
      setReplayTarget(null);
      void qc.invalidateQueries({ queryKey: ['admin-webhooks-deliveries'] });
    },
    onError: (err) => toast.error(formatAdminErrorFa(err)),
  });

  const endpoints = endpointsQuery.data?.items ?? [];
  const deliveries = deliveriesQuery.data?.items ?? [];

  return (
    <AdminShell
      title="وب‌هوک‌ها و رویدادها"
      subtitle="مدیریت آدرس‌های دریافت وب‌هوک، امضای HMAC، تست آنی و گزارش تلاش‌های ارسال"
    >
      <div className="space-y-6">
        {!canOperate && !meQuery.isLoading ? (
          <ReadOnlyRoleBanner roleLabel={role ? ROLE_LABELS_FA[role] : undefined} />
        ) : null}

        {canOperate && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Webhook className="h-4 w-4 text-primary" />
                <span>افزودن نقطه پایانی وب‌هوک</span>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <form
                className="space-y-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  createEndpointMutation.mutate();
                }}
              >
                <div className="grid gap-3 md:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="wh-url">آدرس وب‌هوک (URL)</Label>
                    <Input
                      id="wh-url"
                      dir="ltr"
                      type="url"
                      required
                      placeholder="https://bot.example.ir/webhooks/tazhadpay"
                      value={url}
                      onChange={(e) => setUrl(e.target.value)}
                      className="font-mono text-xs"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="wh-desc">توضیح (اختیاری)</Label>
                    <Input
                      id="wh-desc"
                      placeholder="مثلاً: ربات تلگرام اصلی"
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                    />
                  </div>
                </div>

                <div>
                  <div className="mb-2 text-xs font-medium text-muted-foreground">
                    رویدادهای فیلترشده (در صورت خالی بودن، همه رویدادها ارسال می‌شوند)
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {PAYMENT_LINK_EVENTS.map((ev) => {
                      const checked = selectedEvents.includes(ev);
                      return (
                        <label
                          key={ev}
                          className={cn(
                            'inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 font-mono text-xs transition-all',
                            checked
                              ? 'border-primary/60 bg-primary/10 text-primary font-semibold'
                              : 'border-border/80 bg-muted/30 text-muted-foreground hover:bg-muted/60',
                          )}
                        >
                          <input
                            type="checkbox"
                            className="h-3.5 w-3.5 rounded accent-primary"
                            checked={checked}
                            onChange={(e) => {
                              if (e.target.checked) setSelectedEvents((p) => [...p, ev]);
                              else setSelectedEvents((p) => p.filter((x) => x !== ev));
                            }}
                          />
                          <span>{ev}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                <Button type="submit" disabled={createEndpointMutation.isPending}>
                  <Plus className="h-4 w-4" />
                  <span>{createEndpointMutation.isPending ? 'در حال ثبت...' : 'ثبت وب‌هوک'}</span>
                </Button>
              </form>

              {revealedSecret && (
                <div className="mt-4 space-y-3 rounded-2xl border border-amber-300/70 bg-amber-50/70 p-4 text-xs text-amber-950 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-200">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-bold">کلید امضای جدید (فقط یک‌بار نمایش داده می‌شود)</p>
                      <code dir="ltr" className="mt-1 inline-block break-all font-mono font-bold">
                        {revealedSecret}
                      </code>
                    </div>
                    <CopyButton value={revealedSecret} label="کپی کلید" toastMessage="کلید وب‌هوک کپی شد" />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-amber-300/50 pt-2">
                    <label className="inline-flex cursor-pointer items-center gap-2">
                      <input
                        type="checkbox"
                        className="h-4 w-4 rounded accent-primary"
                        checked={secretAck}
                        onChange={(e) => setSecretAck(e.target.checked)}
                      />
                      <span>کلید امضا را در جای امن ذخیره کردم.</span>
                    </label>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={!secretAck}
                      onClick={() => {
                        setRevealedSecret(null);
                        setSecretAck(false);
                      }}
                    >
                      بستن و پاک‌کردن از صفحه
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader>
            <CardTitle>نقاط پایانی ثبت‌شده ({toPersianDigits(endpoints.length)})</CardTitle>
          </CardHeader>
          <CardContent>
            {endpointsQuery.isLoading ? (
              <TableSkeleton rows={3} cols={4} />
            ) : endpointsQuery.isError ? (
              <QueryErrorBanner
                error={endpointsQuery.error}
                title="دریافت نقاط پایانی وب‌هوک انجام نشد."
                onRetry={() => void endpointsQuery.refetch()}
              />
            ) : endpoints.length === 0 ? (
              <EmptyState
                icon={Webhook}
                title="نقطه پایانی وب‌هوکی ثبت نشده است"
                description="برای دریافت رویدادهای پرداخت با امضای HMAC، نشانی HTTPS اضافه کنید."
              />
            ) : (
              <>
                <div className="grid gap-3 md:hidden">
                  {endpoints.map((ep) => (
                    <div key={ep.id} className="space-y-2.5 rounded-2xl border border-border/80 bg-card p-4 shadow-card">
                      <div className="flex items-start justify-between gap-2">
                        <div dir="ltr" className="min-w-0 flex-1 break-all font-mono text-xs font-semibold">
                          {ep.url}
                        </div>
                        <Badge variant={ep.active ? 'success' : 'secondary'}>
                          {ep.active ? 'فعال' : 'غیرفعال'}
                        </Badge>
                      </div>
                      {ep.description && <p className="text-xs text-muted-foreground">{ep.description}</p>}
                      <p dir="ltr" className="font-mono text-[11px] text-muted-foreground">
                        {ep.events.length === 0 ? 'ALL (*)' : ep.events.join(', ')}
                      </p>
                      {canOperate && (
                        <div className="flex flex-wrap gap-1.5 border-t border-border/60 pt-2">
                          <Button size="sm" variant="outline" onClick={() => toggleEndpointMutation.mutate(ep)}>
                            {ep.active ? 'غیرفعال' : 'فعال'}
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => testEndpointMutation.mutate(ep.id)}>
                            <Send className="h-3.5 w-3.5" />
                            <span>ارسال تست</span>
                          </Button>
                          <Button size="sm" variant="destructive" onClick={() => setDeleteTarget(ep)}>
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
                <div className="hidden md:block">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>آدرس</TableHead>
                        <TableHead>رویدادها</TableHead>
                        <TableHead>وضعیت</TableHead>
                        <TableHead>عملیات</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {endpoints.map((ep) => (
                        <TableRow key={ep.id}>
                          <TableCell dir="ltr" className="text-end font-mono text-xs">
                            <div className="break-all">{ep.url}</div>
                            {ep.description && (
                              <div className="text-[11px] text-muted-foreground">{ep.description}</div>
                            )}
                          </TableCell>
                          <TableCell dir="ltr" className="text-end font-mono text-xs">
                            {ep.events.length === 0 ? 'ALL (*)' : ep.events.join(', ')}
                          </TableCell>
                          <TableCell>
                            <Badge variant={ep.active ? 'success' : 'secondary'}>
                              {ep.active ? 'فعال' : 'غیرفعال'}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            {canOperate ? (
                              <div className="flex flex-wrap gap-1.5">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={toggleEndpointMutation.isPending}
                                  onClick={() => toggleEndpointMutation.mutate(ep)}
                                >
                                  {ep.active ? 'غیرفعال' : 'فعال'}
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={testEndpointMutation.isPending}
                                  onClick={() => testEndpointMutation.mutate(ep.id)}
                                >
                                  <Send className="h-3.5 w-3.5" />
                                  <span>ارسال تست</span>
                                </Button>
                                <Button
                                  size="sm"
                                  variant="destructive"
                                  aria-label={`حذف وب‌هوک ${ep.url}`}
                                  onClick={() => setDeleteTarget(ep)}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              </div>
                            ) : (
                              <span className="text-xs text-muted-foreground">فقط مشاهده</span>
                            )}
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

        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-3">
            <CardTitle>گزارش ارسال‌های وب‌هوک</CardTitle>
            <div className="w-40">
              <Select
                aria-label="فیلتر وضعیت ارسال"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">همه وضعیت‌ها</option>
                <option value="pending">در صف</option>
                <option value="sent">ارسال موفق</option>
                <option value="failed">ناموفق</option>
              </Select>
            </div>
          </CardHeader>
          <CardContent>
            {deliveriesQuery.isLoading ? (
              <TableSkeleton rows={5} cols={7} />
            ) : deliveriesQuery.isError ? (
              <QueryErrorBanner
                error={deliveriesQuery.error}
                title="دریافت تاریخچه ارسال وب‌هوک انجام نشد."
                onRetry={() => void deliveriesQuery.refetch()}
              />
            ) : deliveries.length === 0 ? (
              <EmptyState
                icon={Webhook}
                title="ارسال وب‌هوکی ثبت نشده است"
                description="پس از ثبت رویدادهای پرداخت یا ارسال تست، وضعیت ارسال و پاسخ HTTP اینجا نمایش داده می‌شود."
              />
            ) : (
              <>
                <div className="grid gap-3 md:hidden">
                  {deliveries.map((del) => (
                    <div key={del.id} className="space-y-2 rounded-2xl border border-border/80 bg-card p-4 shadow-card">
                      <div className="flex items-center justify-between gap-2">
                        <code dir="ltr" className="font-mono text-xs font-bold">{del.event}</code>
                        <Badge
                          variant={
                            del.status === 'sent'
                              ? 'success'
                              : del.status === 'failed'
                                ? 'destructive'
                                : 'warning'
                          }
                        >
                          {WEBHOOK_STATUS_FA[del.status] ?? del.status}
                        </Badge>
                      </div>
                      <p dir="ltr" className="break-all font-mono text-[11px] text-muted-foreground">
                        {del.target_url ?? '—'}
                      </p>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground tabular-nums">
                        <span>{formatJalaliDateTime(del.created_at)}</span>
                        <span>تلاش: {toPersianDigits(del.attempts)}</span>
                      </div>
                      {canOperate && (
                        <Button size="sm" variant="outline" className="w-full" onClick={() => setReplayTarget(del)}>
                          <RefreshCw className="h-3.5 w-3.5" />
                          <span>ارسال مجدد</span>
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
                <div className="hidden md:block">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>تاریخ</TableHead>
                        <TableHead>رویداد</TableHead>
                        <TableHead>آدرس</TableHead>
                        <TableHead>وضعیت</TableHead>
                        <TableHead>تلاش</TableHead>
                        <TableHead>کد پاسخ / خطا</TableHead>
                        <TableHead>عملیات</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {deliveries.map((del) => (
                        <TableRow key={del.id}>
                          <TableCell className="text-xs tabular-nums">
                            {formatJalaliDateTime(del.created_at)}
                          </TableCell>
                          <TableCell dir="ltr" className="text-end font-mono text-xs">
                            {del.event}
                          </TableCell>
                          <TableCell dir="ltr" className="text-end font-mono text-xs break-all">
                            {del.target_url ?? '—'}
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant={
                                del.status === 'sent'
                                  ? 'success'
                                  : del.status === 'failed'
                                    ? 'destructive'
                                    : 'warning'
                              }
                            >
                              {WEBHOOK_STATUS_FA[del.status] ?? del.status}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-xs tabular-nums">
                            {toPersianDigits(del.attempts)}
                          </TableCell>
                          <TableCell dir="ltr" className="text-end font-mono text-xs">
                            {del.response_code ?? '—'} {del.last_error ? `(${del.last_error})` : ''}
                          </TableCell>
                          <TableCell>
                            {canOperate ? (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => setReplayTarget(del)}
                              >
                                <RefreshCw className="h-3.5 w-3.5" />
                                <span>ارسال مجدد</span>
                              </Button>
                            ) : (
                              <span className="text-xs text-muted-foreground">فقط مشاهده</span>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </>
            )}
            <PaginationControls
              page={page}
              limit={25}
              total={deliveriesQuery.data?.total ?? 0}
              onPageChange={setPage}
              csvUrl={buildBffCsvUrl('webhooks', {
                merchant_id: merchantId || undefined,
                status: statusFilter || undefined,
              })}
            />
          </CardContent>
        </Card>
      </div>

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(next) => {
          if (!next) setDeleteTarget(null);
        }}
        title="حذف نقطه پایانی وب‌هوک"
        description={
          deleteTarget
            ? `نشانی «${deleteTarget.url}» حذف خواهد شد و از این پس رویداد جدیدی به آن ارسال نمی‌شود.`
            : ''
        }
        confirmLabel="حذف وب‌هوک"
        destructive
        loading={deleteEndpointMutation.isPending}
        onConfirm={() => {
          if (deleteTarget) deleteEndpointMutation.mutate(deleteTarget.id);
        }}
      />

      <ConfirmDialog
        open={replayTarget !== null}
        onOpenChange={(next) => {
          if (!next) setReplayTarget(null);
        }}
        title="ارسال مجدد رویداد وب‌هوک"
        description={
          replayTarget
            ? `رویداد ${replayTarget.event} دوباره در صف ارسال به نشانی ${replayTarget.target_url ?? 'ثبت‌شده'} قرار می‌گیرد. سرور فروشگاه باید idempotency را بر اساس شناسه رویداد رعایت کند.`
            : ''
        }
        confirmLabel="زمان‌بندی ارسال مجدد"
        loading={replayDeliveryMutation.isPending}
        onConfirm={() => {
          if (replayTarget) replayDeliveryMutation.mutate(replayTarget.id);
        }}
      />
    </AdminShell>
  );
}

export default function WebhooksPage() {
  return (
    <React.Suspense
      fallback={
        <AdminShell title="وب‌هوک‌ها و رویدادها">
          <Skeleton className="h-72 w-full rounded-2xl" />
        </AdminShell>
      }
    >
      <WebhooksContent />
    </React.Suspense>
  );
}
