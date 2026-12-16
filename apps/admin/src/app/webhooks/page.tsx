'use client';

import { PAYMENT_LINK_EVENTS } from '@resid/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, RefreshCw, Send, Trash2, Webhook } from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { AdminShell } from '@/components/admin-shell';
import { useMerchantScope } from '@/components/merchant-scope';
import { PaginationControls } from '@/components/pagination-controls';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { CopyButton } from '@/components/ui/copy-button';
import { EmptyState } from '@/components/ui/empty-state';
import { Input, Label, Select } from '@/components/ui/input';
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

export default function WebhooksPage() {
  const { merchantId } = useMerchantScope();
  const qc = useQueryClient();
  const [url, setUrl] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [selectedEvents, setSelectedEvents] = React.useState<string[]>([]);
  const [revealedSecret, setRevealedSecret] = React.useState<string | null>(null);
  const [page, setPage] = React.useState(1);
  const [statusFilter, setStatusFilter] = React.useState('');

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
      setUrl('');
      setDescription('');
      setSelectedEvents([]);
      void qc.invalidateQueries({ queryKey: ['admin-webhook-endpoints'] });
    },
    onError: (err) => toast.error(err.message),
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
    onError: (err) => toast.error(err.message),
  });

  const testEndpointMutation = useMutation({
    mutationFn: (id: string) => bffFetch(`webhook-endpoints/${id}/test`, { method: 'POST' }),
    onSuccess: () => {
      toast.success('رویداد آزمایشی webhook.test در صف ارسال قرار گرفت');
      void qc.invalidateQueries({ queryKey: ['admin-webhooks-deliveries'] });
    },
    onError: (err) => toast.error(err.message),
  });

  const deleteEndpointMutation = useMutation({
    mutationFn: (id: string) => bffFetch(`webhook-endpoints/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success('وب‌هوک حذف شد');
      void qc.invalidateQueries({ queryKey: ['admin-webhook-endpoints'] });
    },
    onError: (err) => toast.error(err.message),
  });

  const replayDeliveryMutation = useMutation({
    mutationFn: (id: string) => bffFetch(`webhooks/${id}/replay`, { method: 'POST' }),
    onSuccess: () => {
      toast.success('ارسال مجدد وب‌هوک زمان‌بندی شد');
      void qc.invalidateQueries({ queryKey: ['admin-webhooks-deliveries'] });
    },
    onError: (err) => toast.error(err.message),
  });

  const endpoints = endpointsQuery.data?.items ?? [];
  const deliveries = deliveriesQuery.data?.items ?? [];

  return (
    <AdminShell
      title="وب‌هوک‌ها و رویدادها"
      subtitle="مدیریت آدرس‌های دریافت وب‌هوک، امضای HMAC، تست آنی و گزارش تلاش‌های ارسال"
    >
      <div className="space-y-6">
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
                    placeholder="https://bot.example.ir/webhooks/resid"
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
                <span>ثبت وب‌هوک</span>
              </Button>
            </form>

            {revealedSecret && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-md border border-emerald-300 bg-emerald-50 p-3 text-xs text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200">
                <div>
                  کلید امضای جدید (فقط یک‌بار نمایش داده می‌شود):{' '}
                  <code dir="ltr" className="font-mono font-bold">{revealedSecret}</code>
                </div>
                <CopyButton value={revealedSecret} label="کپی کلید" toastMessage="کلید وب‌هوک کپی شد" />
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>نقاط پایانی ثبت‌شده ({toPersianDigits(endpoints.length)})</CardTitle>
          </CardHeader>
          <CardContent>
            {endpointsQuery.isLoading ? (
              <TableSkeleton rows={3} cols={5} />
            ) : endpoints.length === 0 ? (
              <EmptyState
                icon={Webhook}
                title="نقطه پایانی وب‌هوکی ثبت نشده است"
                description="از فرم بالا یک نشانی HTTPS اضافه کنید تا رویدادهای پرداخت با امضای HMAC ارسال شوند."
              />
            ) : (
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
                        <div>{ep.url}</div>
                        {ep.description && <div className="text-[11px] text-muted-foreground">{ep.description}</div>}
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
                        <div className="flex flex-wrap gap-1.5">
                          <Button size="sm" variant="outline" onClick={() => toggleEndpointMutation.mutate(ep)}>
                            {ep.active ? 'غیرفعال' : 'فعال'}
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => testEndpointMutation.mutate(ep.id)}>
                            <Send className="h-3.5 w-3.5" />
                            <span>ارسال تست</span>
                          </Button>
                          <Button size="sm" variant="destructive" onClick={() => deleteEndpointMutation.mutate(ep.id)}>
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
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
            ) : (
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
                      <TableCell className="text-xs tabular-nums">{formatJalaliDateTime(del.created_at)}</TableCell>
                      <TableCell dir="ltr" className="text-end font-mono text-xs">{del.event}</TableCell>
                      <TableCell dir="ltr" className="text-end font-mono text-xs">{del.target_url ?? '—'}</TableCell>
                      <TableCell>
                        <Badge variant={del.status === 'sent' ? 'success' : del.status === 'failed' ? 'destructive' : 'warning'}>
                          {WEBHOOK_STATUS_FA[del.status] ?? del.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs tabular-nums">{toPersianDigits(del.attempts)}</TableCell>
                      <TableCell dir="ltr" className="text-end font-mono text-xs">
                        {del.response_code ?? '—'} {del.last_error ? `(${del.last_error})` : ''}
                      </TableCell>
                      <TableCell>
                        <Button size="sm" variant="outline" onClick={() => replayDeliveryMutation.mutate(del.id)}>
                          <RefreshCw className="h-3.5 w-3.5" />
                          <span>ارسال مجدد</span>
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
            <PaginationControls
              page={page}
              limit={25}
              total={deliveriesQuery.data?.total ?? 0}
              onPageChange={setPage}
            />
          </CardContent>
        </Card>
      </div>
    </AdminShell>
  );
}
