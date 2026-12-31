'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { QrCode, Smartphone } from 'lucide-react';
import { useParams } from 'next/navigation';
import * as React from 'react';
import { toast } from 'sonner';
import { AdminShell } from '@/components/admin-shell';
import { MerchantTabs } from '@/components/merchant-tabs';
import { PaginationControls } from '@/components/pagination-controls';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { CopyButton } from '@/components/ui/copy-button';
import { EmptyState } from '@/components/ui/empty-state';
import { Input, Label, Select } from '@/components/ui/input';
import { QueryErrorBanner, ReadOnlyRoleBanner } from '@/components/ui/query-state';
import { TableSkeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { formatAdminErrorFa, useAdminPermissions } from '@/lib/admin-auth';
import { bffFetch, buildBffCsvUrl } from '@/lib/api-client';
import {
  DEVICE_HEALTH_FA,
  formatJalaliDateTime,
  formatRelativeTimeFa,
  toPersianDigits,
} from '@/lib/format';

interface DeviceItem {
  id: string;
  label: string;
  card_number_masked?: string;
  status: 'pending' | 'active' | 'disabled';
  health_status: string;
  pairing_code?: string | null;
  has_active_pairing_code?: boolean;
  pairing_expires_at: string | null;
  last_heartbeat_at: string | null;
  battery: number | null;
  network: string | null;
  notif_access: boolean;
  version_code?: number | null;
  app_version?: string | null;
  manufacturer?: string | null;
  model?: string | null;
  battery_optimized?: boolean | null;
}

interface CardOption {
  id: string;
  is_shared_in: boolean;
  card_number_masked: string;
  bank_code: string;
}

/** A shared card gets its messages from the phone of the shop that owns it. */
function ownCards({ items }: { items: CardOption[] }) {
  return { items: items.filter((card) => !card.is_shared_in) };
}

export default function MerchantDevicesPage() {
  const { id } = useParams<{ id: string }>();
  const qc = useQueryClient();
  const { canOperate, isSupportOnly } = useAdminPermissions(id);
  const [page, setPage] = React.useState(1);
  const [cardId, setCardId] = React.useState('');
  const [label, setLabel] = React.useState('');
  const [simLabel, setSimLabel] = React.useState('');
  const [issuedCode, setIssuedCode] = React.useState<string | null>(null);
  const [confirmToggle, setConfirmToggle] = React.useState<DeviceItem | null>(null);

  const cardsQuery = useQuery({
    queryKey: ['merchant-cards-select', id],
    queryFn: () => bffFetch<{ items: CardOption[] }>(`merchants/${id}/cards?page=1&limit=100`),
    select: ownCards,
  });

  const devicesQuery = useQuery({
    queryKey: ['merchant-devices', id, page],
    queryFn: () =>
      bffFetch<{ items: DeviceItem[]; total: number }>(
        `merchants/${id}/devices?page=${page}&limit=25`,
      ),
  });

  const createPairingMutation = useMutation({
    mutationFn: () =>
      bffFetch<DeviceItem>(`merchants/${id}/devices`, {
        method: 'POST',
        body: JSON.stringify({
          card_id: cardId || cardsQuery.data?.items[0]?.id,
          label: label.trim(),
          sim_label: simLabel.trim() || null,
        }),
      }),
    onSuccess: (dev) => {
      toast.success('کد جفت‌سازی 8 رقمی صادر شد (معتبر 10 دقیقه)');
      setIssuedCode(dev.pairing_code ?? null);
      setLabel('');
      setSimLabel('');
      void qc.invalidateQueries({ queryKey: ['merchant-devices', id] });
    },
    onError: (err) => toast.error(formatAdminErrorFa(err)),
  });

  const toggleMutation = useMutation({
    mutationFn: (d: DeviceItem) =>
      bffFetch(`devices/${d.id}/${d.status === 'disabled' ? 'enable' : 'disable'}`, {
        method: 'POST',
      }),
    onSuccess: () => {
      toast.success('وضعیت دستگاه بروزرسانی شد');
      setConfirmToggle(null);
      void qc.invalidateQueries({ queryKey: ['merchant-devices', id] });
    },
    onError: (err) => toast.error(formatAdminErrorFa(err)),
  });

  const rePairMutation = useMutation({
    mutationFn: (d: DeviceItem) =>
      bffFetch<DeviceItem>(`devices/${d.id}/re-pair`, { method: 'POST' }),
    onSuccess: (dev) => {
      toast.success('کد جفت‌سازی جدید صادر شد (معتبر 10 دقیقه)');
      setIssuedCode(dev.pairing_code ?? null);
      void qc.invalidateQueries({ queryKey: ['merchant-devices', id] });
    },
    onError: (err) => toast.error(formatAdminErrorFa(err)),
  });

  const items = devicesQuery.data?.items ?? [];

  return (
    <AdminShell title="دستگاه‌های رله فروشنده">
      <MerchantTabs merchantId={id} />
      {isSupportOnly && <ReadOnlyRoleBanner />}

      {canOperate && (
      <Card className="mb-6">
        <CardHeader>
          <CardTitle>ایجاد کد جفت‌سازی دستگاه اندروید</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            className="grid gap-3 md:grid-cols-4"
            onSubmit={(e) => {
              e.preventDefault();
              createPairingMutation.mutate();
            }}
          >
            <div className="space-y-1">
              <Label htmlFor="md-card">کارت متصل</Label>
              <Select
                id="md-card"
                value={cardId || cardsQuery.data?.items[0]?.id || ''}
                onChange={(e) => setCardId(e.target.value)}
              >
                {(cardsQuery.data?.items ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.bank_code} - {c.card_number_masked}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="md-label">برچسب گوشی</Label>
              <Input
                id="md-label"
                required
                placeholder="گوشی صندوق 1"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="md-sim">سیم‌کارت (اختیاری)</Label>
              <Input
                id="md-sim"
                placeholder="MCI-SIM1"
                value={simLabel}
                onChange={(e) => setSimLabel(e.target.value)}
              />
            </div>
            <div className="flex items-end">
              <Button type="submit" className="w-full" disabled={createPairingMutation.isPending}>
                صدور کد جفت‌سازی
              </Button>
            </div>
          </form>

          {issuedCode && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-100">
              <div>
                کد جفت‌سازی ۸ رقمی یک‌بارمصرف (اعتبار ۱۰ دقیقه · فقط همین یک‌بار نمایش داده می‌شود):{' '}
                <span dir="ltr" className="font-mono text-lg font-bold tracking-wider">
                  {issuedCode}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <CopyButton value={issuedCode} label="کپی کد" toastMessage="کد جفت‌سازی کپی شد" variant="outline" showText />
                <Button type="button" size="sm" variant="ghost" onClick={() => setIssuedCode(null)}>
                  بستن و پاک‌کردن
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
      )}

      <Card>
        <CardContent className="pt-5">
          {devicesQuery.isLoading ? (
            <TableSkeleton rows={4} cols={8} />
          ) : devicesQuery.isError ? (
            <QueryErrorBanner error={devicesQuery.error} onRetry={() => void devicesQuery.refetch()} />
          ) : items.length === 0 ? (
            <EmptyState icon={Smartphone} title="دستگاهی ثبت نشده است" />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>نام دستگاه</TableHead>
                  <TableHead>کارت</TableHead>
                  <TableHead>سلامت</TableHead>
                  <TableHead>کد جفت‌سازی</TableHead>
                  <TableHead>باتری / شبکه</TableHead>
                  <TableHead>دسترسی اعلان</TableHead>
                  <TableHead>آخرین ضربان</TableHead>
                  <TableHead>عملیات</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((d) => (
                  <TableRow key={d.id}>
                    <TableCell className="font-medium">{d.label}</TableCell>
                    <TableCell dir="ltr" className="text-end font-mono text-xs">
                      {d.card_number_masked ?? '—'}
                    </TableCell>
                    <TableCell>
                      <Badge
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
                    </TableCell>
                    <TableCell className="text-xs">
                      {d.status === 'pending' ? (
                        d.has_active_pairing_code ? (
                          <Badge variant="warning">کد فعال (10 دقیقه)</Badge>
                        ) : (
                          <span className="text-muted-foreground">کد منقضی</span>
                        )
                      ) : (
                        'متصل / هش امن'
                      )}
                    </TableCell>
                    <TableCell className="text-xs tabular-nums">
                      {d.battery !== null ? `${toPersianDigits(d.battery)}٪` : '—'} / {d.network ?? '—'}
                      {d.version_code ? (
                        <span className="block font-mono text-[10px] text-muted-foreground" dir="ltr">
                          v{d.app_version ?? '?'} ({d.version_code})
                        </span>
                      ) : null}
                    </TableCell>
                    <TableCell>
                      <Badge variant={d.notif_access ? 'success' : 'destructive'}>
                        {d.notif_access ? 'دارد' : 'ندارد'}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs tabular-nums" title={formatJalaliDateTime(d.last_heartbeat_at)}>
                      {formatRelativeTimeFa(d.last_heartbeat_at)}
                    </TableCell>
                    <TableCell>
                      {canOperate && (
                        <div className="flex items-center gap-1.5">
                          <Button
                            type="button"
                            variant={d.status === 'disabled' ? 'default' : 'outline'}
                            size="sm"
                            onClick={() => setConfirmToggle(d)}
                          >
                            {d.status === 'disabled' ? 'فعال‌سازی' : 'غیرفعال'}
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => rePairMutation.mutate(d)}
                            disabled={rePairMutation.isPending}
                          >
                            <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>جفت‌سازی مجدد</span>
                          </Button>
                        </div>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}

          <PaginationControls
            page={page}
            limit={25}
            total={devicesQuery.data?.total ?? 0}
            onPageChange={setPage}
            csvUrl={buildBffCsvUrl('devices', { merchant_id: id })}
          />
        </CardContent>
      </Card>

      <ConfirmDialog
        open={Boolean(confirmToggle)}
        onOpenChange={(open) => {
          if (!open) setConfirmToggle(null);
        }}
        destructive={confirmToggle?.status !== 'disabled'}
        title={confirmToggle?.status === 'disabled' ? 'فعال‌سازی دستگاه' : 'غیرفعال‌سازی دستگاه'}
        description={`آیا وضعیت دستگاه «${confirmToggle?.label ?? ''}» تغییر کند؟`}
        loading={toggleMutation.isPending}
        onConfirm={() => {
          if (confirmToggle) void toggleMutation.mutateAsync(confirmToggle);
        }}
      />
    </AdminShell>
  );
}
