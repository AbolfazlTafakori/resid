'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { PAYMENT_LINK_EVENTS } from '@resid/shared';
import { Plus, RefreshCw, Send, Trash2, Webhook } from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { MerchantShell } from '@/components/merchant-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { CopyButton } from '@/components/ui/copy-button';
import { EmptyState } from '@/components/ui/empty-state';
import { Input, Label } from '@/components/ui/input';
import { TableSkeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { merchantBffFetch } from '@/lib/api-client';
import { cn, formatJalaliDateTime, toPersianDigits, WEBHOOK_STATUS_FA } from '@/lib/format';

interface EndpointItem {
  id: string;
  url: string;
  events: string[];
  description: string | null;
  active: boolean;
  created_at: string;
}

interface DeliveryItem {
  id: string;
  event: string;
  status: string;
  attempts: number;
  response_code: number | null;
  last_error: string | null;
  created_at: string;
}

interface OutboxEventItem {
  id: string;
  event: string;
  order_id: string | null;
  created_at: string;
}

export default function MerchantWebhooksPage() {
  const qc = useQueryClient();
  const [url, setUrl] = React.useState('');
  const [desc, setDesc] = React.useState('');
  const [selectedEvents, setSelectedEvents] = React.useState<string[]>([
    'payment_link.paid',
    'payment_link.paid_review',
    'payment_link.expired',
  ]);
  const [issuedSecret, setIssuedSecret] = React.useState<string | null>(null);

  const endpointsQuery = useQuery({
    queryKey: ['merchant-portal', 'webhook-endpoints'],
    queryFn: () => merchantBffFetch<{ items: EndpointItem[] }>('webhooks/endpoints'),
  });

  const deliveriesQuery = useQuery({
    queryKey: ['merchant-portal', 'webhook-deliveries'],
    queryFn: () => merchantBffFetch<{ items: DeliveryItem[] }>('webhooks/deliveries?page=1&limit=25'),
  });

  const eventsQuery = useQuery({
    queryKey: ['merchant-portal', 'webhook-events'],
    queryFn: () => merchantBffFetch<{ items: OutboxEventItem[] }>('webhooks/events?page=1&limit=25'),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      merchantBffFetch<EndpointItem & { secret?: string }>('webhooks/endpoints', {
        method: 'POST',
        body: JSON.stringify({
          url: url.trim(),
          events: selectedEvents,
          description: desc.trim() || undefined,
          active: true,
        }),
      }),
    onSuccess: (res) => {
      toast.success('نقطه پایانی وب‌هوک ایجاد شد');
      if (res.secret) setIssuedSecret(res.secret);
      setUrl('');
      setDesc('');
      void qc.invalidateQueries({ queryKey: ['merchant-portal', 'webhook-endpoints'] });
    },
    onError: (err) => toast.error(err.message),
  });

  const endpointAction = useMutation({
    mutationFn: ({ id, action, active }: { id: string; action: 'toggle' | 'delete' | 'test'; active?: boolean }) => {
      if (action === 'delete') return merchantBffFetch(`webhooks/endpoints/${id}`, { method: 'DELETE' });
      if (action === 'test') return merchantBffFetch(`webhooks/endpoints/${id}/test`, { method: 'POST' });
      return merchantBffFetch(`webhooks/endpoints/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ active }),
      });
    },
    onSuccess: (_r, vars) => {
      toast.success(
        vars.action === 'test'
          ? 'رویداد آزمایشی در صف ارسال قرار گرفت'
          : vars.action === 'delete'
            ? 'نقطه پایانی حذف شد'
            : 'وضعیت به‌روزرسانی شد',
      );
      void qc.invalidateQueries({ queryKey: ['merchant-portal', 'webhook-endpoints'] });
      void qc.invalidateQueries({ queryKey: ['merchant-portal', 'webhook-deliveries'] });
    },
    onError: (err) => toast.error(err.message),
  });

  const replayMutation = useMutation({
    mutationFn: ({ kind, id }: { kind: 'deliveries' | 'events'; id: string }) =>
      merchantBffFetch(`webhooks/${kind}/${id}/replay`, { method: 'POST' }),
    onSuccess: () => {
      toast.success('بازپخش وب‌هوک در صف قرار گرفت');
      void qc.invalidateQueries({ queryKey: ['merchant-portal', 'webhook-deliveries'] });
    },
    onError: (err) => toast.error(err.message),
  });

  const toggleEvent = (evt: string) => {
    setSelectedEvents((prev) =>
      prev.includes(evt) ? prev.filter((item) => item !== evt) : [...prev, evt],
    );
  };

  const endpoints = endpointsQuery.data?.items ?? [];
  const deliveries = deliveriesQuery.data?.items ?? [];
  const outboxEvents = eventsQuery.data?.items ?? [];

  return (
    <MerchantShell
      title="وب‌هوک‌ها و رویدادها"
      subtitle="مدیریت آدرس‌های دریافت وب‌هوک با امضای HMAC و مشاهده گزارش ارسال‌ها"
    >
      {issuedSecret && (
        <Card className="mb-6 border-emerald-300 bg-emerald-50/70 dark:border-emerald-800 dark:bg-emerald-950/40">
          <CardContent className="flex flex-wrap items-center justify-between gap-2 py-4 text-xs">
            <div>
              <span className="font-semibold">کلید امضای Endpoint جدید (نمایش یک‌باره): </span>
              <code dir="ltr" className="font-mono font-bold">{issuedSecret}</code>
            </div>
            <CopyButton value={issuedSecret} label="کپی کلید" toastMessage="کلید وب‌هوک کپی شد" showText />
          </CardContent>
        </Card>
      )}

      <Card className="mb-6">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>افزودن نقطه پایانی جدید (Webhook Endpoint)</span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              createMutation.mutate();
            }}
          >
            <div className="grid gap-3 md:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="mw-url">آدرس HTTPS دریافت وب‌هوک</Label>
                <Input
                  id="mw-url"
                  dir="ltr"
                  type="url"
                  required
                  placeholder="https://shop.ir/api/resid-webhook"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  className="font-mono text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="mw-desc">توضیح (اختیاری)</Label>
                <Input
                  id="mw-desc"
                  placeholder="سرور اصلی فروشگاه"
                  value={desc}
                  onChange={(e) => setDesc(e.target.value)}
                />
              </div>
            </div>
            <div className="flex flex-wrap gap-2 text-xs">
              {PAYMENT_LINK_EVENTS.filter((ev) => ev !== 'webhook.test').map((ev) => {
                const checked = selectedEvents.includes(ev);
                return (
                  <label
                    key={ev}
                    className={cn(
                      'inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 font-mono transition-all',
                      checked
                        ? 'border-primary/60 bg-primary/10 text-primary font-semibold'
                        : 'border-border/80 bg-muted/30 text-muted-foreground hover:bg-muted/60',
                    )}
                  >
                    <input
                      type="checkbox"
                      className="h-3.5 w-3.5 rounded accent-primary"
                      checked={checked}
                      onChange={() => toggleEvent(ev)}
                    />
                    <span>{ev}</span>
                  </label>
                );
              })}
            </div>
            <Button type="submit" disabled={createMutation.isPending || selectedEvents.length === 0}>
              <Webhook className="h-4 w-4" aria-hidden="true" />
              <span>ثبت Endpoint</span>
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card className="mb-6">
        <CardHeader>
          <CardTitle className="text-base">آدرس‌های ثبت‌شده</CardTitle>
        </CardHeader>
        <CardContent>
          {endpointsQuery.isLoading ? (
            <TableSkeleton rows={3} cols={4} />
          ) : endpoints.length === 0 ? (
            <EmptyState
              icon={Webhook}
              title="Endpoint وب‌هوکی ثبت نشده است"
              description="از فرم بالا یک آدرس ثبت کنید تا رویدادهای پرداخت به‌صورت خودکار ارسال شوند."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>URL</TableHead>
                  <TableHead>رویدادها</TableHead>
                  <TableHead>وضعیت</TableHead>
                  <TableHead>عملیات</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {endpoints.map((ep) => (
                  <TableRow key={ep.id}>
                    <TableCell>
                      <div dir="ltr" className="font-mono text-xs font-semibold">{ep.url}</div>
                      {ep.description && (
                        <div className="text-[11px] text-muted-foreground">{ep.description}</div>
                      )}
                    </TableCell>
                    <TableCell className="text-[11px] font-mono" dir="ltr">
                      {ep.events.join(', ')}
                    </TableCell>
                    <TableCell>
                      <Badge variant={ep.active ? 'success' : 'secondary'}>
                        {ep.active ? 'فعال' : 'غیرفعال'}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1.5">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={endpointAction.isPending}
                          onClick={() => endpointAction.mutate({ id: ep.id, action: 'test' })}
                        >
                          <Send className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>تست</span>
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={endpointAction.isPending}
                          onClick={() =>
                            endpointAction.mutate({ id: ep.id, action: 'toggle', active: !ep.active })
                          }
                        >
                          {ep.active ? 'توقف' : 'فعال'}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="destructive"
                          disabled={endpointAction.isPending}
                          onClick={() => endpointAction.mutate({ id: ep.id, action: 'delete' })}
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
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

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">گزارش تحویل‌ها (Deliveries)</CardTitle>
          </CardHeader>
          <CardContent>
            {deliveriesQuery.isLoading ? (
              <TableSkeleton rows={3} cols={4} />
            ) : deliveries.length === 0 ? (
              <p className="text-xs text-muted-foreground">موردی ثبت نشده است.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>رویداد</TableHead>
                    <TableHead>وضعیت / کد</TableHead>
                    <TableHead>تلاش</TableHead>
                    <TableHead>بازپخش</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {deliveries.map((d) => (
                    <TableRow key={d.id}>
                      <TableCell dir="ltr" className="font-mono text-[11px]">{d.event}</TableCell>
                      <TableCell className="text-xs">
                        <Badge variant={d.status === 'sent' ? 'success' : 'warning'}>
                          {WEBHOOK_STATUS_FA[d.status] ?? d.status}
                        </Badge>
                        {d.response_code ? ` (${toPersianDigits(d.response_code)})` : ''}
                      </TableCell>
                      <TableCell className="tabular-nums text-xs">{toPersianDigits(d.attempts)}</TableCell>
                      <TableCell>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={replayMutation.isPending}
                          onClick={() => replayMutation.mutate({ kind: 'deliveries', id: d.id })}
                        >
                          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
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
            <CardTitle className="text-base">رویدادهای Outbox</CardTitle>
          </CardHeader>
          <CardContent>
            {eventsQuery.isLoading ? (
              <TableSkeleton rows={3} cols={3} />
            ) : outboxEvents.length === 0 ? (
              <p className="text-xs text-muted-foreground">رویدادی ثبت نشده است.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>رویداد</TableHead>
                    <TableHead>زمان</TableHead>
                    <TableHead>بازپخش</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {outboxEvents.map((ev) => (
                    <TableRow key={ev.id}>
                      <TableCell dir="ltr" className="font-mono text-[11px]">{ev.event}</TableCell>
                      <TableCell className="text-xs text-muted-foreground tabular-nums">
                        {formatJalaliDateTime(ev.created_at)}
                      </TableCell>
                      <TableCell>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={replayMutation.isPending}
                          onClick={() => replayMutation.mutate({ kind: 'events', id: ev.id })}
                        >
                          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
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
    </MerchantShell>
  );
}
