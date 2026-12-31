'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Battery,
  BatteryWarning,
  Bell,
  BellOff,
  ClipboardCopy,
  Cpu,
  Eye,
  KeyRound,
  QrCode,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Wifi,
} from 'lucide-react';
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Input, Select } from '@/components/ui/input';
import { QueryErrorBanner, ReadOnlyRoleBanner } from '@/components/ui/query-state';
import { CardGridSkeleton } from '@/components/ui/skeleton';
import { StatCard } from '@/components/ui/stat-card';
import { formatAdminErrorFa, ROLE_LABELS_FA, useAdminPermissions } from '@/lib/admin-auth';
import { bffFetch, buildBffCsvUrl } from '@/lib/api-client';
import {
  cn,
  DEVICE_HEALTH_FA,
  formatJalaliDateTime,
  formatRelativeTimeFa,
  toPersianDigits,
} from '@/lib/format';

interface DeviceGridItem {
  id: string;
  merchant_id: string;
  merchant_name?: string;
  device_uuid?: string | null;
  label: string;
  sim_label: string | null;
  card_number_masked?: string;
  bank_code?: string;
  status: 'pending' | 'active' | 'disabled';
  health_status: 'online' | 'stale' | 'offline' | 'pending' | 'disabled';
  pairing_code?: string | null;
  has_active_pairing_code?: boolean;
  pairing_expires_at: string | null;
  battery: number | null;
  network: string | null;
  notif_access: boolean;
  app_version: string | null;
  version_code?: number | null;
  model?: string | null;
  android_version?: string | null;
  manufacturer?: string | null;
  battery_optimized?: boolean | null;
  exact_alarm?: boolean | null;
  sim_count?: number | null;
  last_sms_at?: string | null;
  queue_depth?: number | null;
  dev_override?: boolean;
  dev_override_code?: string | null;
  last_heartbeat_at: string | null;
}

interface DiagnosticBundleResponse {
  generated_at: string;
  device: DeviceGridItem;
  telemetry: Record<string, unknown>;
  recent_events: Array<{
    ts: string;
    level: string;
    category: string;
    message: string;
    detail?: string | null;
  }>;
  phone_export_instructions?: { fa: string; en: string };
}

export default function DevicesHealthGridPage() {
  const qc = useQueryClient();
  const { merchantId } = useMerchantScope();
  const { canOperate, role, meQuery } = useAdminPermissions(merchantId || undefined);
  const [page, setPage] = React.useState(1);
  const [status, setStatus] = React.useState('');
  const [pendingToggle, setPendingToggle] = React.useState<DeviceGridItem | null>(null);
  const [pendingRePair, setPendingRePair] = React.useState<DeviceGridItem | null>(null);
  const [issuedRePair, setIssuedRePair] = React.useState<DeviceGridItem | null>(null);
  const [detailDevice, setDetailDevice] = React.useState<DeviceGridItem | null>(null);
  const [copyingBundleId, setCopyingBundleId] = React.useState<string | null>(null);

  const diagnosticsQuery = useQuery({
    queryKey: ['device-diagnostics', detailDevice?.id],
    enabled: Boolean(detailDevice?.id),
    queryFn: () => bffFetch<DiagnosticBundleResponse>(`devices/${detailDevice?.id}/diagnostics`),
  });

  const rotateDevOverrideMutation = useMutation({
    mutationFn: (deviceId: string) =>
      bffFetch<DeviceGridItem>(`devices/${deviceId}/dev-override/rotate`, { method: 'POST' }),
    onSuccess: (updated) => {
      toast.success('کد توسعه‌دهنده جدید ایجاد و وضعیت HTTP غیرفعال شد');
      setDetailDevice(updated);
      void qc.invalidateQueries({ queryKey: ['devices-grid'] });
      void qc.invalidateQueries({ queryKey: ['device-diagnostics', updated.id] });
    },
    onError: (err) => toast.error(formatAdminErrorFa(err)),
  });

  const handleCopyDiagnosticBundle = async (device: DeviceGridItem) => {
    setCopyingBundleId(device.id);
    try {
      const bundle = await bffFetch<DiagnosticBundleResponse>(`devices/${device.id}/diagnostics`);
      const text = JSON.stringify(bundle, null, 2);
      try {
        await navigator.clipboard.writeText(text);
        toast.success(`بسته عیب‌یابی «${device.label}» کپی شد`);
      } catch {
        setDetailDevice(device);
        toast.info('کلیپ‌بورد در دسترس نیست؛ بسته در پنجره جزئیات نمایش داده شد');
      }
    } catch (err) {
      toast.error(formatAdminErrorFa(err));
    } finally {
      setCopyingBundleId(null);
    }
  };

  const query = useQuery({
    queryKey: ['devices-grid', merchantId, page, status],
    queryFn: () => {
      const qs = new URLSearchParams({ page: String(page), limit: '24' });
      if (merchantId) qs.set('merchant_id', merchantId);
      if (status) qs.set('status', status);
      return bffFetch<{ items: DeviceGridItem[]; total: number }>(`devices?${qs.toString()}`);
    },
    refetchInterval: 20_000,
  });

  const toggleMutation = useMutation({
    mutationFn: (d: DeviceGridItem) =>
      bffFetch(`devices/${d.id}/${d.status === 'disabled' ? 'enable' : 'disable'}`, {
        method: 'POST',
      }),
    onSuccess: (_, d) => {
      toast.success(
        d.status === 'disabled' ? `دستگاه «${d.label}» فعال شد` : `دستگاه «${d.label}» غیرفعال شد`,
      );
      setPendingToggle(null);
      void qc.invalidateQueries({ queryKey: ['devices-grid'] });
    },
    onError: (err) => toast.error(formatAdminErrorFa(err)),
  });

  const rePairMutation = useMutation({
    mutationFn: (d: DeviceGridItem) =>
      bffFetch<DeviceGridItem>(`devices/${d.id}/re-pair`, {
        method: 'POST',
      }),
    onSuccess: (updated) => {
      toast.success('کد جفت‌سازی 8 رقمی جدید صادر شد (معتبر 10 دقیقه)');
      setPendingRePair(null);
      setIssuedRePair(updated);
      void qc.invalidateQueries({ queryKey: ['devices-grid'] });
    },
    onError: (err) => toast.error(formatAdminErrorFa(err)),
  });

  const devices = query.data?.items ?? [];
  const onlineCount = devices.filter((d) => d.health_status === 'online').length;
  const offlineOrStaleCount = devices.filter(
    (d) => d.health_status === 'offline' || d.health_status === 'stale',
  ).length;
  const noNotifCount = devices.filter((d) => d.status === 'active' && !d.notif_access).length;

  return (
    <AdminShell
      title="شبکه سلامت دستگاه‌های رله (Android)"
      subtitle="پایش ضربان قلب، سطح باتری، محدودیت‌های سیستم‌عامل، دسترسی اعلان، سیم‌کارت و نسخه برنامه"
      actions={
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void qc.invalidateQueries({ queryKey: ['devices-grid'] })}
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>بروزرسانی</span>
          </Button>
          <div className="w-40">
            <Select
              aria-label="فیلتر وضعیت دستگاه"
              className="h-8 text-xs"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
            >
              <option value="">همه دستگاه‌ها</option>
              <option value="active">فعال</option>
              <option value="pending">در انتظار جفت‌سازی</option>
              <option value="disabled">غیرفعال</option>
            </Select>
          </div>
        </div>
      }
    >
      {/* Fleet Summary Strip */}
      {!canOperate && !meQuery.isLoading ? (
        <ReadOnlyRoleBanner roleLabel={role ? ROLE_LABELS_FA[role] : undefined} />
      ) : null}
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard
          title="دستگاه‌های آنلاین"
          value={toPersianDigits(onlineCount)}
          unit={`از ${toPersianDigits(devices.length)}`}
          sub="متصل و در حال ارسال ضربان منظم"
          icon={Smartphone}
          tone="blue"
          loading={query.isLoading}
        />
        <StatCard
          title="آفلاین یا دارای تاخیر"
          value={toPersianDigits(offlineOrStaleCount)}
          unit="دستگاه"
          sub="نیازمند بررسی اتصال اینترنت یا باتری"
          icon={AlertTriangle}
          tone={offlineOrStaleCount > 0 ? 'rose' : 'slate'}
          loading={query.isLoading}
        />
        <StatCard
          title="فاقد دسترسی اعلان بانکی"
          value={toPersianDigits(noNotifCount)}
          unit="دستگاه"
          sub="دسترسی Notification Listener غیرفعال است"
          icon={BellOff}
          tone={noNotifCount > 0 ? 'amber' : 'slate'}
          loading={query.isLoading}
        />
      </div>

      {query.isLoading ? (
        <CardGridSkeleton count={6} />
      ) : query.isError ? (
        <QueryErrorBanner
          error={query.error}
          title="دریافت فهرست دستگاه‌های رله انجام نشد."
          onRetry={() => void query.refetch()}
        />
      ) : devices.length === 0 ? (
        <Card>
          <CardContent className="pt-6">
            <EmptyState
              icon={Smartphone}
              title="دستگاهی ثبت نشده است"
              description="از بخش فروشندگان ← دستگاه‌ها یک کد جفت‌سازی 8 رقمی جدید بسازید و روی گوشی صندوق وارد کنید."
            />
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {devices.map((d) => {
            const isAlert = d.health_status === 'offline' || d.health_status === 'stale';
            const lowBattery = d.battery !== null && d.battery < 20;
            const hardwareLabel = [d.manufacturer, d.model].filter(Boolean).join(' ');
            return (
              <Card
                key={d.id}
                className={cn(
                  'flex flex-col justify-between transition-all hover:shadow-elevated',
                  isAlert && 'border-destructive/45',
                )}
              >
                <CardHeader className="flex flex-row items-start justify-between gap-2 border-b border-border/60 pb-3.5">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="relative flex h-2.5 w-2.5 shrink-0">
                        {isAlert && (
                          <span className="motion-safe:animate-ping absolute inline-flex h-full w-full rounded-full bg-destructive opacity-75" />
                        )}
                        <span
                          className={cn(
                            'relative inline-flex h-2.5 w-2.5 rounded-full',
                            d.health_status === 'online'
                              ? 'bg-emerald-500'
                              : d.health_status === 'stale'
                                ? 'bg-amber-500'
                                : d.health_status === 'offline'
                                  ? 'bg-destructive'
                                  : 'bg-muted-foreground',
                          )}
                        />
                      </span>
                      <CardTitle className="truncate">{d.label}</CardTitle>
                    </div>
                    <p className="mt-1 truncate text-[11px] text-muted-foreground">
                      {d.merchant_name ?? '—'} {d.sim_label ? `· ${d.sim_label}` : ''}
                    </p>
                  </div>
                  <Badge
                    dot
                    variant={
                      d.health_status === 'online'
                        ? 'success'
                        : d.health_status === 'stale' || d.health_status === 'pending'
                          ? 'warning'
                          : d.health_status === 'offline'
                            ? 'destructive'
                            : 'secondary'
                    }
                  >
                    {DEVICE_HEALTH_FA[d.health_status] ?? d.health_status}
                  </Badge>
                </CardHeader>

                <CardContent className="space-y-3 pt-4 text-xs">
                  <div className="flex items-center justify-between rounded-lg border border-border/60 bg-muted/30 px-2.5 py-2">
                    <span className="text-muted-foreground">کارت متصل:</span>
                    <span>
                      <span dir="ltr" className="font-mono font-semibold text-foreground">
                        {d.card_number_masked ?? '—'}
                      </span>{' '}
                      <span className="text-[11px] text-muted-foreground">({d.bank_code ?? '—'})</span>
                    </span>
                  </div>

                  {hardwareLabel && (
                    <div className="flex items-center justify-between text-muted-foreground">
                      <span className="flex items-center gap-1.5">
                        <Cpu className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>سخت‌افزار:</span>
                      </span>
                      <span dir="ltr" className="truncate font-mono text-[11px] font-medium text-foreground">
                        {hardwareLabel} {d.android_version ? `· Android ${d.android_version}` : ''}
                      </span>
                    </div>
                  )}

                  {/* Battery progress bar */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1.5 text-muted-foreground">
                        {lowBattery ? (
                          <BatteryWarning className="h-3.5 w-3.5 text-destructive" aria-hidden="true" />
                        ) : (
                          <Battery className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        <span>سطح باتری</span>
                      </span>
                      <span className={cn('font-semibold tabular-nums', lowBattery && 'text-destructive')}>
                        {d.battery !== null ? `${toPersianDigits(d.battery)}٪` : 'نامشخص'}
                      </span>
                    </div>
                    {d.battery !== null && (
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                        <div
                          className={cn(
                            'h-full rounded-full transition-all',
                            lowBattery
                              ? 'bg-destructive'
                              : d.battery < 45
                                ? 'bg-amber-500'
                                : 'bg-emerald-500',
                          )}
                          style={{ width: `${Math.min(100, Math.max(0, d.battery))}%` }}
                        />
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div className="flex items-center gap-1.5 rounded-lg border border-border/60 bg-muted/40 px-2.5 py-2">
                      <Wifi className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                      <span className="truncate font-medium">{d.network ?? '—'}</span>
                    </div>
                    <div className="flex items-center gap-1.5 rounded-lg border border-border/60 bg-muted/40 px-2.5 py-2">
                      {d.notif_access ? (
                        <Bell className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                      ) : (
                        <BellOff className="h-3.5 w-3.5 shrink-0 text-destructive" aria-hidden="true" />
                      )}
                      <span className={cn('font-medium', d.notif_access ? 'text-emerald-700 dark:text-emerald-300' : 'text-destructive')}>
                        {d.notif_access ? 'اعلان فعال' : 'اعلان غیرفعال'}
                      </span>
                    </div>
                  </div>

                  {/* Battery optimization & Exact alarm telemetry pills */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {d.battery_optimized !== null && d.battery_optimized !== undefined && (
                      <Badge variant={d.battery_optimized ? 'warning' : 'success'} className="gap-1 text-[10px]">
                        {d.battery_optimized ? (
                          <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                        ) : (
                          <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                        )}
                        <span>{d.battery_optimized ? 'محدودیت باتری فعال' : 'معاف از باتری'}</span>
                      </Badge>
                    )}
                    {d.exact_alarm !== null && d.exact_alarm !== undefined && (
                      <Badge variant={d.exact_alarm ? 'secondary' : 'warning'} className="text-[10px]">
                        {d.exact_alarm ? 'Exact Alarm' : 'بدون Exact Alarm'}
                      </Badge>
                    )}
                    {d.sim_count !== null && d.sim_count !== undefined && (
                      <Badge variant="outline" className="text-[10px] tabular-nums">
                        {toPersianDigits(d.sim_count)} سیم‌کارت
                      </Badge>
                    )}
                    {d.dev_override && (
                      <Badge variant="warning" className="gap-1 text-[10px]">
                        <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                        <span>HTTP توسعه‌دهنده</span>
                      </Badge>
                    )}
                  </div>

                  <div className="space-y-1.5 border-t border-border/60 pt-2.5 text-[11px]">
                    <div className="flex items-center justify-between text-muted-foreground">
                      <span>آخرین ضربان / پیامک:</span>
                      <span className="tabular-nums font-medium text-foreground">
                        <span title={formatJalaliDateTime(d.last_heartbeat_at)}>
                          {formatRelativeTimeFa(d.last_heartbeat_at)}
                        </span>
                        {' / '}
                        <span title={formatJalaliDateTime(d.last_sms_at)}>
                          {formatRelativeTimeFa(d.last_sms_at)}
                        </span>
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-muted-foreground">
                      <span>صف آفلاین / نسخه:</span>
                      <span className="tabular-nums">
                        {d.queue_depth !== null && d.queue_depth !== undefined
                          ? `${toPersianDigits(d.queue_depth)} در صف`
                          : '—'}{' '}
                        ·{' '}
                        <span dir="ltr" className="font-mono text-foreground">
                          {d.app_version ?? '—'}
                          {d.version_code ? ` (${d.version_code})` : ''}
                        </span>
                      </span>
                    </div>
                  </div>

                  {d.status === 'pending' && (
                    <div className="flex items-center justify-between rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-amber-900 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200">
                      <span>وضعیت کد جفت‌سازی:</span>
                      <span className="font-semibold">
                        {d.has_active_pairing_code ? 'فعال (10 دقیقه)' : 'منقضی'}
                      </span>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-1.5 border-t border-border/60 pt-3">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setDetailDevice(d)}
                      aria-label={`جزئیات کامل ${d.label}`}
                    >
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>جزئیات</span>
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={copyingBundleId === d.id}
                      onClick={() => void handleCopyDiagnosticBundle(d)}
                      aria-label={`کپی بسته عیب‌یابی ${d.label}`}
                    >
                      <ClipboardCopy className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{copyingBundleId === d.id ? '...' : 'کپی عیب‌یابی'}</span>
                    </Button>
                    {canOperate && (
                      <>
                        <Button
                          type="button"
                          size="sm"
                          variant={d.status === 'disabled' ? 'default' : 'secondary'}
                          onClick={() => setPendingToggle(d)}
                        >
                          {d.status === 'disabled' ? 'فعال‌سازی' : 'غیرفعال‌سازی'}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => setPendingRePair(d)}
                          aria-label={`جفت‌سازی مجدد ${d.label}`}
                        >
                          <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>جفت‌سازی مجدد</span>
                        </Button>
                      </>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <PaginationControls
        page={page}
        limit={24}
        total={query.data?.total ?? 0}
        onPageChange={setPage}
        csvUrl={buildBffCsvUrl('devices', {
          merchant_id: merchantId || undefined,
          status: status || undefined,
        })}
      />

      <ConfirmDialog
        open={Boolean(pendingToggle)}
        onOpenChange={(open) => {
          if (!open) setPendingToggle(null);
        }}
        destructive={pendingToggle?.status !== 'disabled'}
        title={pendingToggle?.status === 'disabled' ? 'فعال‌سازی دستگاه' : 'غیرفعال‌سازی دستگاه'}
        description={
          pendingToggle?.status === 'disabled'
            ? `آیا می‌خواهید دستگاه «${pendingToggle.label}» دوباره فعال شود؟`
            : `با غیرفعال کردن «${pendingToggle?.label ?? ''}»، درخواست‌های پیامک ارسالی از این گوشی رد خواهند شد.`
        }
        confirmLabel={pendingToggle?.status === 'disabled' ? 'بله، فعال شود' : 'بله، غیرفعال شود'}
        loading={toggleMutation.isPending}
        onConfirm={() => {
          if (pendingToggle) void toggleMutation.mutateAsync(pendingToggle);
        }}
      />

      <ConfirmDialog
        open={Boolean(pendingRePair)}
        onOpenChange={(open) => {
          if (!open) setPendingRePair(null);
        }}
        destructive
        title="صدور کد جفت‌سازی 8 رقمی جدید"
        description={`با جفت‌سازی مجدد «${pendingRePair?.label ?? ''}»، کلید امنیتی فعلی گوشی ابطال شده و یک کد 8 رقمی یک‌بارمصرف با اعتبار 10 دقیقه صادر می‌شود.`}
        confirmLabel="ابطال کلید و صدور کد جدید"
        loading={rePairMutation.isPending}
        onConfirm={() => {
          if (pendingRePair) void rePairMutation.mutateAsync(pendingRePair);
        }}
      />

      <Dialog
        open={Boolean(issuedRePair)}
        onOpenChange={(open) => {
          if (!open) setIssuedRePair(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>کد جفت‌سازی 8 رقمی (نمایش یک‌باره)</DialogTitle>
            <DialogDescription>
              این کد یک‌بارمصرف را ظرف 10 دقیقه در اپلیکیشن رله TazhadPAY روی گوشی «{issuedRePair?.label ?? ''}» وارد کنید. پس از بستن این پنجره امکان مشاهده مجدد وجود ندارد.
            </DialogDescription>
          </DialogHeader>
          {issuedRePair?.pairing_code && (
            <div className="space-y-4">
              <div className="flex items-center justify-between rounded-lg border bg-muted p-4">
                <span dir="ltr" className="font-mono text-2xl font-bold tracking-[0.25em] text-primary">
                  {issuedRePair.pairing_code}
                </span>
                <CopyButton
                  value={issuedRePair.pairing_code}
                  label="کپی کد"
                  toastMessage="کد جفت‌سازی کپی شد"
                  variant="outline"
                  showText
                />
              </div>
              <Button type="button" className="w-full" onClick={() => setIssuedRePair(null)}>
                بستن
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Full Device Telemetry Modal */}
      <Dialog
        open={Boolean(detailDevice)}
        onOpenChange={(open) => {
          if (!open) setDetailDevice(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>جزئیات کامل تله‌متری دستگاه: {detailDevice?.label ?? ''}</DialogTitle>
            <DialogDescription>اطلاعات سخت‌افزاری، نسخه برنامه و وضعیت پایداری گزارش‌شده در آخرین ضربان قلب</DialogDescription>
          </DialogHeader>
          {detailDevice && (
            <div className="max-h-[75vh] space-y-3 overflow-y-auto text-xs pe-1">
              <div className="space-y-2">
                {[
                  ['شناسه دستگاه (Device ID)', detailDevice.id, true],
                  ['شناسه یکتای گوشی (UUID)', detailDevice.device_uuid ?? '—', true],
                  ['سازنده و مدل', [detailDevice.manufacturer, detailDevice.model].filter(Boolean).join(' ') || '—', true],
                  ['نسخه اندروید', detailDevice.android_version ?? '—', true],
                  ['نسخه اپلیکیشن / کد نسخه', `${detailDevice.app_version ?? '—'} (code ${detailDevice.version_code ?? '—'})`, true],
                  ['محدودیت باتری (Doze)', detailDevice.battery_optimized === true ? 'فعال (نیازمند معافیت)' : detailDevice.battery_optimized === false ? 'معاف / بدون محدودیت' : 'نامشخص', false],
                  ['دسترسی شنونده اعلان', detailDevice.notif_access ? 'فعال' : 'غیرفعال', false],
                  ['مجوز Exact Alarm', detailDevice.exact_alarm === true ? 'دارد' : detailDevice.exact_alarm === false ? 'ندارد' : 'نامشخص', false],
                  ['تعداد سیم‌کارت / برچسب', `${detailDevice.sim_count !== null && detailDevice.sim_count !== undefined ? toPersianDigits(detailDevice.sim_count) : '—'} (${detailDevice.sim_label ?? '—'})`, false],
                  ['عمق صف آفلاین', detailDevice.queue_depth !== null && detailDevice.queue_depth !== undefined ? toPersianDigits(detailDevice.queue_depth) : '—', false],
                  ['حالت HTTP توسعه‌دهنده', detailDevice.dev_override ? 'فعال (هشدار امنیتی: شبکه محلی)' : 'غیرفعال (HTTPS الزامی)', false],
                  ['آخرین پیامک ثبت‌شده', formatJalaliDateTime(detailDevice.last_sms_at), false],
                  ['آخرین ضربان قلب', formatJalaliDateTime(detailDevice.last_heartbeat_at), false],
                ].map(([k, v, ltr]) => (
                  <div key={String(k)} className="flex items-center justify-between gap-2 rounded border bg-muted/30 px-3 py-2">
                    <span className="text-muted-foreground">{k}:</span>
                    <span dir={ltr ? 'ltr' : 'rtl'} className={ltr ? 'font-mono font-medium' : 'font-medium'}>
                      {String(v)}
                    </span>
                  </div>
                ))}
              </div>

              {/* The shops this one phone carries (owner/admin only in backend). */}
              {canOperate && <DeviceMerchants deviceId={detailDevice.id} />}

              {/* Owner Developer HTTP Override Section */}
              {canOperate && (
                <div className="space-y-2 rounded-lg border border-amber-300 bg-amber-50/80 p-3 text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 font-semibold">
                      <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>کد بازگشایی HTTP توسعه‌دهنده (32 کاراکتر)</span>
                    </span>
                    {detailDevice.dev_override && (
                      <Badge variant="warning" className="text-[10px]">فعال در دستگاه</Badge>
                    )}
                  </div>
                  <p className="text-[11px] leading-relaxed text-amber-900 dark:text-amber-200">
                    فقط برای گوشی تست مالک در شبکه محلی (LAN)؛ هرگز در گوشی فروشگاه‌ها یا محیط واقعی استفاده نشود. در بیلد Release صرفاً پس از وارد کردن این کد، آدرس <code dir="ltr" className="font-mono">http://</code> به IP خصوصی پذیرفته می‌شود.
                  </p>
                  {detailDevice.dev_override_code && (
                    <div className="flex items-center justify-between gap-2 rounded border border-amber-300/70 bg-background/80 px-2.5 py-1.5">
                      <code dir="ltr" className="font-mono text-[11px] font-semibold tracking-wider select-all">
                        {detailDevice.dev_override_code}
                      </code>
                      <div className="flex items-center gap-1">
                        <CopyButton
                          value={detailDevice.dev_override_code}
                          label="کپی کد توسعه‌دهنده"
                          toastMessage="کد توسعه‌دهنده کپی شد"
                          size="sm"
                        />
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={rotateDevOverrideMutation.isPending}
                          onClick={() => void rotateDevOverrideMutation.mutateAsync(detailDevice.id)}
                        >
                          بازنشانی کد
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Recent Heartbeat Events & Diagnostic Bundle Export */}
              <div className="space-y-2 rounded-lg border bg-muted/20 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold">آخرین رویدادها و بسته عیب‌یابی</span>
                  {diagnosticsQuery.data && (
                    <CopyButton
                      value={JSON.stringify(diagnosticsQuery.data, null, 2)}
                      label="کپی کامل JSON"
                      toastMessage="بسته JSON عیب‌یابی کپی شد"
                      size="sm"
                      variant="outline"
                      showText
                    />
                  )}
                </div>
                {diagnosticsQuery.data?.phone_export_instructions && (
                  <p className="text-[11px] text-muted-foreground leading-relaxed">
                    {diagnosticsQuery.data.phone_export_instructions.fa}
                  </p>
                )}
                {diagnosticsQuery.data?.recent_events && diagnosticsQuery.data.recent_events.length > 0 ? (
                  <div dir="ltr" className="max-h-40 space-y-1 overflow-y-auto rounded border bg-background p-2 font-mono text-[11px]">
                    {diagnosticsQuery.data.recent_events.map((ev, i) => (
                      <div key={`${ev.ts}-${i}`} className="border-b last:border-b-0 pb-1">
                        <span className="text-muted-foreground">{ev.ts}</span> [{ev.level}] {ev.category}: {ev.message}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-muted-foreground">
                    هنوز رویداد ثبت‌شده‌ای از گوشی در این دوره دریافت نشده است.
                  </p>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </AdminShell>
  );
}

interface DeviceMerchantList {
  paired_merchant_id: string;
  merchants: { id: string; name: string; slug: string }[];
}

/**
 * One phone can stand next to the accounts of several shops. Which shop a deposit belongs to is settled
 * by the card the bank message names, so carrying another shop here is safe: it widens which accounts
 * this phone's messages may be about, and nothing else. The phone itself needs no change — it relays the
 * same messages either way. The shop it was paired with is always carried and is changed by re-pairing.
 */
function DeviceMerchants({ deviceId }: { deviceId: string }) {
  const qc = useQueryClient();
  const [merchantId, setMerchantId] = React.useState('');

  const list = useQuery({
    queryKey: ['device-merchants', deviceId],
    queryFn: () => bffFetch<DeviceMerchantList>(`devices/${deviceId}/merchants`),
  });

  const add = useMutation({
    mutationFn: (id: string) =>
      bffFetch<DeviceMerchantList>(`devices/${deviceId}/merchants`, {
        method: 'POST',
        body: JSON.stringify({ merchant_id: id }),
      }),
    onSuccess: () => {
      toast.success('فروشگاه به این گوشی اضافه شد');
      setMerchantId('');
      void qc.invalidateQueries({ queryKey: ['device-merchants', deviceId] });
    },
    onError: (err) => toast.error(formatAdminErrorFa(err)),
  });

  const remove = useMutation({
    mutationFn: (id: string) =>
      bffFetch<DeviceMerchantList>(`devices/${deviceId}/merchants/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success('فروشگاه از این گوشی برداشته شد');
      void qc.invalidateQueries({ queryKey: ['device-merchants', deviceId] });
    },
    onError: (err) => toast.error(formatAdminErrorFa(err)),
  });

  const extra = list.data?.merchants ?? [];

  return (
    <div className="space-y-2 rounded-lg border p-3">
      <div className="font-semibold">فروشگاه‌هایی که این گوشی پوشش می‌دهد</div>
      <p className="text-[11px] leading-relaxed text-muted-foreground">
        این گوشی پیامک حساب‌های چند فروشگاه را می‌خواند. اینکه هر واریز مال کدام فروشگاه است، از روی
        کارتی که در خود پیامک آمده تعیین می‌شود، نه از روی گوشی. فروشگاهی که گوشی با آن جفت شده همیشه
        پوشش داده می‌شود و با «جفت‌سازی دوباره» عوض می‌شود.
      </p>

      {extra.length > 0 ? (
        <div className="space-y-1.5">
          {extra.map((m) => (
            <div key={m.id} className="flex items-center justify-between gap-2 rounded border bg-muted/30 px-3 py-2">
              <span className="font-medium">
                {m.name} <span dir="ltr" className="font-mono text-[11px] text-muted-foreground">({m.slug})</span>
              </span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={remove.isPending}
                onClick={() => remove.mutate(m.id)}
              >
                برداشتن
              </Button>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-[11px] text-muted-foreground">
          فعلاً فقط همان فروشگاهی که گوشی با آن جفت شده.
        </p>
      )}

      <div className="flex items-center gap-2 pt-1">
        <Input
          dir="ltr"
          value={merchantId}
          onChange={(e: React.ChangeEvent<HTMLInputElement>) => setMerchantId(e.target.value)}
          placeholder="شناسه فروشگاه (UUID)"
          className="font-mono text-[11px]"
        />
        <Button
          type="button"
          size="sm"
          disabled={merchantId.trim().length === 0 || add.isPending}
          onClick={() => add.mutate(merchantId.trim())}
        >
          افزودن
        </Button>
      </div>
    </div>
  );
}
