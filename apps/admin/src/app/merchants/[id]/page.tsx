'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowUpLeft,
  Coins,
  CreditCard,
  FileText,
  ShoppingBag,
  Smartphone,
  Webhook,
} from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import * as React from 'react';
import { toast } from 'sonner';
import { AdminShell } from '@/components/admin-shell';
import { MerchantTabs } from '@/components/merchant-tabs';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { CopyButton } from '@/components/ui/copy-button';
import { EmptyState } from '@/components/ui/empty-state';
import { QueryErrorBanner } from '@/components/ui/query-state';
import { Skeleton } from '@/components/ui/skeleton';
import { StatCard } from '@/components/ui/stat-card';
import { formatAdminErrorFa, useAdminPermissions } from '@/lib/admin-auth';
import { bffFetch } from '@/lib/api-client';
import {
  formatJalaliDateTime,
  formatRelativeTimeFa,
  formatRial,
  formatTomanParts,
  toPersianDigits,
} from '@/lib/format';

interface MerchantDetail {
  id: string;
  name: string;
  slug: string;
  status: 'active' | 'suspended';
  plan_id: string | null;
  webhook_url: string | null;
  has_webhook_secret: boolean;
  created_at: string;
  updated_at: string;
}

interface SummarySnapshot {
  paid_total_rial: number;
  paid_count: number;
  unmatched_count: number;
  failed_webhooks_count: number;
  online_devices_count: number;
  total_devices_count: number;
  recent_activity: Array<{
    kind: 'paid' | 'unmatched';
    id: string;
    title: string;
    amount_rial: number | null;
    at: string;
  }>;
}

interface PlanOption {
  id: string;
  name: string;
  display_name_fa: string;
  fee_percent: string;
}

interface AuditEntry {
  id: string;
  action: string;
  entity: string;
  entityId: string;
  createdAt: string;
}

export default function MerchantOverviewPage() {
  const { id } = useParams<{ id: string }>();
  const qc = useQueryClient();
  const { canOperate } = useAdminPermissions(id);
  const [statusConfirmOpen, setStatusConfirmOpen] = React.useState(false);

  const merchantQuery = useQuery({
    queryKey: ['merchant', id],
    queryFn: () => bffFetch<MerchantDetail>(`merchants/${id}`),
  });

  const summaryQuery = useQuery({
    queryKey: ['orders', 'summary', id],
    queryFn: () => bffFetch<SummarySnapshot>(`orders/summary?merchant_id=${encodeURIComponent(id)}`),
  });

  const cardsQuery = useQuery({
    queryKey: ['merchant-cards-count', id],
    queryFn: () =>
      bffFetch<{ total: number }>(`merchants/${id}/cards?page=1&limit=1&status=active`),
  });

  const plansQuery = useQuery({
    queryKey: ['plans'],
    queryFn: () => bffFetch<{ items: PlanOption[] }>('plans'),
  });

  const auditQuery = useQuery({
    queryKey: ['merchant-recent-audit', id],
    queryFn: () =>
      bffFetch<{ items: AuditEntry[] }>(`audit?merchant_id=${encodeURIComponent(id)}&page=1&limit=5`),
  });

  const toggleStatusMutation = useMutation({
    mutationFn: (currentStatus: 'active' | 'suspended') =>
      bffFetch(`merchants/${id}/${currentStatus === 'active' ? 'suspend' : 'activate'}`, {
        method: 'POST',
      }),
    onSuccess: () => {
      toast.success('وضعیت فروشنده با موفقیت تغییر کرد');
      setStatusConfirmOpen(false);
      void qc.invalidateQueries({ queryKey: ['merchant', id] });
      void qc.invalidateQueries({ queryKey: ['merchants'] });
    },
    onError: (err) => toast.error(formatAdminErrorFa(err)),
  });

  const m = merchantQuery.data;
  const s = summaryQuery.data;
  const volumeToman = s ? formatTomanParts(s.paid_total_rial) : null;
  const activePlan = (plansQuery.data?.items ?? []).find((p) => p.id === m?.plan_id);
  const recentOrders = (s?.recent_activity ?? []).filter((a) => a.kind === 'paid').slice(0, 5);

  return (
    <AdminShell
      title={m ? `نمای کلی فروشنده: ${m.name}` : 'نمای کلی فروشنده'}
      subtitle={m ? `شناسه یکتا: ${m.slug} · مدیریت هویت، وضعیت عملیاتی و دسترسی‌ها` : undefined}
      actions={
        m && canOperate ? (
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" asChild>
              <Link href={`/merchants/${id}/settings`}>تنظیمات و پلن</Link>
            </Button>
            <Button
              type="button"
              size="sm"
              variant={m.status === 'active' ? 'destructive' : 'default'}
              onClick={() => setStatusConfirmOpen(true)}
            >
              {m.status === 'active' ? 'تعلیق فروشنده' : 'فعال‌سازی فروشنده'}
            </Button>
          </div>
        ) : undefined
      }
    >
      <MerchantTabs merchantId={id} />

      {merchantQuery.isError && (
        <QueryErrorBanner
          error={merchantQuery.error}
          onRetry={() => void merchantQuery.refetch()}
          className="mb-6"
        />
      )}

      {/* Operational KPI Strip for Merchant */}
      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          href={`/merchants/${id}/sales`}
          title="حجم پرداخت تاییدشده"
          value={volumeToman ? volumeToman.tomanNumber : null}
          unit="تومان"
          remainderBadge={volumeToman?.remainderText}
          sub={s ? `${formatRial(s.paid_total_rial)} (${toPersianDigits(s.paid_count)} سفارش)` : ''}
          icon={Coins}
          tone="blue"
          loading={summaryQuery.isLoading}
        />
        <StatCard
          href={`/merchants/${id}/cards`}
          title="کارت‌های فعال"
          value={cardsQuery.data ? toPersianDigits(cardsQuery.data.total) : null}
          unit="کارت"
          sub="کارت‌های متصل برای رزرو سفارش"
          icon={CreditCard}
          tone="sky"
          loading={cardsQuery.isLoading}
        />
        <StatCard
          href={`/merchants/${id}/devices`}
          title="سلامت دستگاه‌ها"
          value={
            s
              ? `${toPersianDigits(s.online_devices_count)} / ${toPersianDigits(s.total_devices_count)}`
              : null
          }
          unit="آنلاین"
          sub={s ? `${toPersianDigits(s.failed_webhooks_count)} وب‌هوک ناموفق` : ''}
          icon={Smartphone}
          tone={s && s.failed_webhooks_count > 0 ? 'rose' : 'emerald'}
          loading={summaryQuery.isLoading}
        />
        <StatCard
          href="/unmatched"
          title="مغایرت‌های باز"
          value={s ? toPersianDigits(s.unmatched_count) : null}
          unit="پیام"
          sub="پیامک‌های نیازمند بررسی اپراتور"
          icon={AlertTriangle}
          tone={s && s.unmatched_count > 0 ? 'amber' : 'slate'}
          loading={summaryQuery.isLoading}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Identity, Plan, Webhook Health */}
        <Card className="rounded-2xl">
          <CardHeader className="pb-3">
            <CardTitle>هویت و پیکربندی فروشنده</CardTitle>
            <CardDescription>مشخصات ثبت‌شده در پلتفرم TazhadPAY</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            {merchantQuery.isLoading ? (
              <Skeleton className="h-44 w-full" />
            ) : m ? (
              <>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">شناسه (UUID):</span>
                  <div className="flex min-w-0 items-center gap-1">
                    <bdi dir="ltr" className="truncate font-mono text-foreground">{m.id}</bdi>
                    <CopyButton value={m.id} label="کپی شناسه" toastMessage="شناسه کپی شد" size="icon" className="h-6 w-6" />
                  </div>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Slug:</span>
                  <bdi dir="ltr" className="font-mono font-semibold text-foreground">{m.slug}</bdi>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">وضعیت:</span>
                  <Badge dot variant={m.status === 'active' ? 'success' : 'destructive'}>
                    {m.status === 'active' ? 'فعال' : 'معلق'}
                  </Badge>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">پلن تعرفه:</span>
                  <Badge variant="outline">
                    {activePlan
                      ? `${activePlan.display_name_fa} (${toPersianDigits(activePlan.fee_percent)}٪)`
                      : 'پیش‌فرض سامانه'}
                  </Badge>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">سلامت وب‌هوک:</span>
                  <Badge
                    variant={
                      s && s.failed_webhooks_count > 0
                        ? 'destructive'
                        : m.webhook_url
                          ? 'success'
                          : 'secondary'
                    }
                  >
                    <Webhook className="h-3 w-3" aria-hidden="true" />
                    <span>
                      {!m.webhook_url
                        ? 'تنظیم‌نشده'
                        : s && s.failed_webhooks_count > 0
                          ? `${toPersianDigits(s.failed_webhooks_count)} خطای ارسال`
                          : 'سالم / فعال'}
                    </span>
                  </Badge>
                </div>
                <div className="flex items-center justify-between border-t border-border/60 pt-2.5">
                  <span className="text-muted-foreground">تاریخ ایجاد:</span>
                  <span className="tabular-nums">{formatJalaliDateTime(m.created_at)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">آخرین بروزرسانی:</span>
                  <span className="tabular-nums">{formatRelativeTimeFa(m.updated_at)}</span>
                </div>
              </>
            ) : null}
          </CardContent>
        </Card>

        {/* Recent Paid Orders */}
        <Card className="rounded-2xl">
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <div>
              <CardTitle>سفارش‌های اخیر</CardTitle>
              <CardDescription>آخرین واریزهای تاییدشده این فروشگاه</CardDescription>
            </div>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/orders" className="text-primary">
                <span>سفارش‌ها</span>
                <ArrowUpLeft className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            {summaryQuery.isLoading ? (
              <Skeleton className="h-44 w-full" />
            ) : recentOrders.length === 0 ? (
              <EmptyState
                icon={ShoppingBag}
                title="سفارش پرداخت‌شده‌ای ثبت نشده"
                description="سفارش‌های موفق اخیر این فروشنده اینجا نمایش داده می‌شوند."
              />
            ) : (
              <div className="space-y-2">
                {recentOrders.map((ord) => (
                  <Link
                    key={ord.id}
                    href={`/orders/${ord.id}`}
                    className="flex items-center justify-between gap-2 rounded-xl border border-border/75 bg-muted/25 px-3 py-2.5 text-xs transition-colors hover:border-primary/40 hover:bg-primary/5"
                  >
                    <div className="min-w-0">
                      <bdi dir="ltr" className="block truncate font-mono font-semibold text-foreground">
                        {ord.title}
                      </bdi>
                      <span className="text-[11px] text-muted-foreground tabular-nums">
                        {formatRelativeTimeFa(ord.at)}
                      </span>
                    </div>
                    <span className="shrink-0 font-bold text-primary tabular-nums">
                      {ord.amount_rial ? `${formatTomanParts(ord.amount_rial).tomanNumber} تومان` : '—'}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Recent Audit Events */}
        <Card className="rounded-2xl">
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <div>
              <CardTitle>رویدادهای ممیزی اخیر</CardTitle>
              <CardDescription>آخرین تغییرات مدیریتی ثبت‌شده</CardDescription>
            </div>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/audit" className="text-primary">
                <span>گزارش ممیزی</span>
                <ArrowUpLeft className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            {auditQuery.isLoading ? (
              <Skeleton className="h-44 w-full" />
            ) : auditQuery.isError ? (
              <QueryErrorBanner error={auditQuery.error} onRetry={() => void auditQuery.refetch()} />
            ) : (auditQuery.data?.items ?? []).length === 0 ? (
              <EmptyState
                icon={FileText}
                title="رویدادی ثبت نشده است"
                description="تغییرات پیکربندی و عملیات این فروشنده در دفتر ممیزی ثبت می‌شوند."
              />
            ) : (
              <div className="space-y-2">
                {(auditQuery.data?.items ?? []).map((ev) => (
                  <div
                    key={ev.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-border/75 bg-muted/25 px-3 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <Badge variant="outline" className="font-mono text-[10px]">
                        <bdi dir="ltr">{ev.action}</bdi>
                      </Badge>
                      <p className="mt-1 truncate text-[11px] text-muted-foreground">
                        <bdi dir="ltr" className="font-mono">{ev.entity}</bdi> ·{' '}
                        <bdi dir="ltr" className="font-mono">{ev.entityId.slice(0, 8)}…</bdi>
                      </p>
                    </div>
                    <span className="shrink-0 text-[11px] text-muted-foreground tabular-nums">
                      {formatRelativeTimeFa(ev.createdAt)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {m && (
        <ConfirmDialog
          open={statusConfirmOpen}
          onOpenChange={setStatusConfirmOpen}
          destructive={m.status === 'active'}
          title={m.status === 'active' ? 'تعلیق فروشنده' : 'فعال‌سازی فروشنده'}
          description={
            m.status === 'active'
              ? `آیا از تعلیق فروشگاه «${m.name}» مطمئن هستید؟ ثبت سفارش و دریافت پیامک متوقف خواهد شد.`
              : `آیا می‌خواهید فعالیت فروشگاه «${m.name}» دوباره برقرار شود؟`
          }
          confirmLabel={m.status === 'active' ? 'بله، معلق شود' : 'بله، فعال شود'}
          loading={toggleStatusMutation.isPending}
          onConfirm={() => void toggleStatusMutation.mutateAsync(m.status)}
        />
      )}
    </AdminShell>
  );
}
