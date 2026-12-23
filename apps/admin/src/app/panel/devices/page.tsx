'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bug, Plus, QrCode, ShieldOff, Smartphone } from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { MerchantShell } from '@/components/merchant-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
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
import { merchantBffFetch } from '@/lib/api-client';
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
  last_heartbeat_at: string | null;
  battery: number | null;
  network: string | null;
  notif_access: boolean;
  app_version?: string | null;
  version_code?: number | null;
  dev_override?: boolean;
  dev_override_code?: string | null;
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
  const qc = useQueryClient();
  const [cardId, setCardId] = React.useState('');
  const [label, setLabel] = React.useState('');
  const [simLabel, setSimLabel] = React.useState('');
  const [issuedCode, setIssuedCode] = React.useState<string | null>(null);
  const [toggleTarget, setToggleTarget] = React.useState<DeviceItem | null>(null);
  const [diagDeviceId, setDiagDeviceId] = React.useState<string | null>(null);

  const cardsQuery = useQuery({
    queryKey: ['merchant-portal', 'cards-select'],
    queryFn: () => merchantBffFetch<{ items: CardOption[] }>('cards?page=1&limit=100'),
    select: ownCards,
  });

  const devicesQuery = useQuery({
    queryKey: ['merchant-portal', 'devices'],
    queryFn: () => merchantBffFetch<{ items: DeviceItem[]; total: number }>('devices?page=1&limit=50'),
  });

  const diagQuery = useQuery({
    queryKey: ['merchant-portal', 'device-diag', diagDeviceId],
    queryFn: () => merchantBffFetch<Record<string, unknown>>(`devices/${diagDeviceId ?? ''}/diagnostics`),
    enabled: Boolean(diagDeviceId),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      merchantBffFetch<DeviceItem>('devices', {
        method: 'POST',
        body: JSON.stringify({
          card_id: cardId || cardsQuery.data?.items[0]?.id,
          label: label.trim(),
          ...(simLabel.trim() ? { sim_label: simLabel.trim() } : {}),
        }),
      }),
    onSuccess: (res) => {
      toast.success('کد 8 رقمی جفت‌سازی (معتبر برای 10 دقیقه) صادر شد');
      setIssuedCode(res.pairing_code ?? null);
      setLabel('');
      setSimLabel('');
      void qc.invalidateQueries({ queryKey: ['merchant-portal', 'devices'] });
    },
    onError: (err) => toast.error(err.message),
  });

  const statusMutation = useMutation({
    mutationFn: (d: DeviceItem) => {
      const action = d.status === 'disabled' ? 'enable' : 'disable';
      return merchantBffFetch(`devices/${d.id}/${action}`, { method: 'POST' });
    },
    onSuccess: () => {
      toast.success('وضعیت دستگاه به‌روزرسانی شد');
      setToggleTarget(null);
      void qc.invalidateQueries({ queryKey: ['merchant-portal', 'devices'] });
    },
    onError: (err) => toast.error(err.message),
  });

  const rePairMutation = useMutation({
    mutationFn: (id: string) => merchantBffFetch<DeviceItem>(`devices/${id}/re-pair`, { method: 'POST' }),
    onSuccess: (res) => {
      toast.success('کد جفت‌سازی جدید صادر شد');
      setIssuedCode(res.pairing_code ?? null);
      void qc.invalidateQueries({ queryKey: ['merchant-portal', 'devices'] });
    },
    onError: (err) => toast.error(err.message),
  });

  const devOverrideMutation = useMutation({
    mutationFn: (d: DeviceItem) =>
      merchantBffFetch<DeviceItem>(`devices/${d.id}/dev-override`, {
        method: 'POST',
        body: JSON.stringify({ enabled: !d.dev_override }),
      }),
    onSuccess: (res) => {
      toast.success(
        res.dev_override
          ? 'حالت تست توسعه (HTTP) روی دستگاه فعال شد'
          : 'حالت تست توسعه غیرفعال شد',
      );
      void qc.invalidateQueries({ queryKey: ['merchant-portal', 'devices'] });
    },
    onError: (err) => toast.error(err.message),
  });

  const cards = cardsQuery.data?.items ?? [];
  const devices = devicesQuery.data?.items ?? [];
  const diagJson = diagQuery.data ? JSON.stringify(diagQuery.data, null, 2) : '';

  return (
    <MerchantShell
      title="دستگاه‌های رله اندروید"
      subtitle="جفت‌سازی 8 رقمی (10 دقیقه اعتبار)، پایش سلامت دستگاه، عیب‌یابی و حالت تست"
    >
      {issuedCode && (
        <Card className="mb-6 border-emerald-300 bg-emerald-50/70 dark:border-emerald-800 dark:bg-emerald-950/40">
          <CardContent className="flex flex-wrap items-center justify-between gap-3 py-4 text-xs">
            <div>
              <div className="font-semibold text-emerald-950 dark:text-emerald-100">
                کد جفت‌سازی 8 رقمی (یک‌بارمصرف، معتبر تا 10 دقیقه):
              </div>
              <div dir="ltr" className="mt-1 font-mono text-2xl font-bold tracking-widest">
                {issuedCode}
              </div>
            </div>
            <CopyButton
              value={issuedCode}
              label="کپی کد جفت‌سازی"
              toastMessage="کد 8 رقمی کپی شد"
              showText
            />
          </CardContent>
        </Card>
      )}

      <Card className="mb-6">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>جفت‌سازی دستگاه جدید</span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form
            className="grid gap-3 md:grid-cols-4"
            onSubmit={(e) => {
              e.preventDefault();
              createMutation.mutate();
            }}
          >
            <div className="space-y-1.5">
              <Label htmlFor="md-card">کارت مقصد</Label>
              <Select
                id="md-card"
                value={cardId || cards[0]?.id || ''}
                onChange={(e) => setCardId(e.target.value)}
              >
                {cards.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.card_number_masked} ({c.bank_code})
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="md-label">نام دستگاه</Label>
              <Input
                id="md-label"
                required
                placeholder="گوشی صندوق 1"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="md-sim">برچسب سیم‌کارت (اختیاری)</Label>
              <Input
                id="md-sim"
                placeholder="همراه اول"
                value={simLabel}
                onChange={(e) => setSimLabel(e.target.value)}
              />
            </div>
            <div className="flex items-end">
              <Button type="submit" disabled={createMutation.isPending || cards.length === 0}>
                <QrCode className="h-4 w-4" aria-hidden="true" />
                <span>صدور کد 8 رقمی</span>
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {diagDeviceId && (
        <Card className="mb-6">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm">بسته عیب‌یابی دستگاه</CardTitle>
            <div className="flex gap-2">
              {diagJson && (
                <CopyButton value={diagJson} label="کپی JSON" toastMessage="گزارش عیب‌یابی کپی شد" showText />
              )}
              <Button type="button" size="sm" variant="ghost" onClick={() => setDiagDeviceId(null)}>
                بستن
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {diagQuery.isLoading ? (
              <TableSkeleton rows={3} cols={1} />
            ) : (
              <pre dir="ltr" className="max-h-72 overflow-auto rounded-lg border bg-muted/50 p-3 font-mono text-[11px]">
                {diagJson}
              </pre>
            )}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardContent className="pt-5">
          {devicesQuery.isLoading ? (
            <TableSkeleton rows={4} cols={7} />
          ) : devices.length === 0 ? (
            <EmptyState
              icon={Smartphone}
              title="دستگاهی ثبت نشده است"
              description="ابتدا یک کارت بسازید و سپس با فرم بالا یک کد جفت‌سازی 8 رقمی تولید کنید."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>دستگاه / کارت</TableHead>
                  <TableHead>سلامت</TableHead>
                  <TableHead>باتری / شبکه / دسترسی</TableHead>
                  <TableHead>آخرین ضربان</TableHead>
                  <TableHead>تست توسعه (HTTP)</TableHead>
                  <TableHead>عملیات</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {devices.map((d) => (
                  <TableRow key={d.id}>
                    <TableCell className="text-xs">
                      <div className="font-semibold">{d.label}</div>
                      <div dir="ltr" className="font-mono text-[11px] text-muted-foreground">
                        {d.card_number_masked ?? '—'}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge
                        dot
                        variant={
                          d.health_status === 'online'
                            ? 'success'
                            : d.health_status === 'offline'
                              ? 'destructive'
                              : 'warning'
                        }
                      >
                        {DEVICE_HEALTH_FA[d.health_status] ?? d.health_status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs tabular-nums">
                      <div>
                        {d.battery !== null ? `${toPersianDigits(d.battery)}٪` : '—'} · {d.network ?? '—'}
                      </div>
                      <Badge variant={d.notif_access ? 'success' : 'destructive'} className="mt-1">
                        {d.notif_access ? 'اعلان فعال' : 'اعلان غیرفعال'}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground tabular-nums" title={formatJalaliDateTime(d.last_heartbeat_at)}>
                      {formatRelativeTimeFa(d.last_heartbeat_at)}
                    </TableCell>
                    <TableCell className="space-y-1 text-xs">
                      <Button
                        type="button"
                        size="sm"
                        variant={d.dev_override ? 'default' : 'outline'}
                        disabled={devOverrideMutation.isPending}
                        onClick={() => devOverrideMutation.mutate(d)}
                      >
                        <ShieldOff className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{d.dev_override ? 'فعال (لغو)' : 'فعال‌سازی تست'}</span>
                      </Button>
                      {d.dev_override && d.dev_override_code && (
                        <div dir="ltr" className="font-mono text-[11px] text-muted-foreground">
                          کد: {d.dev_override_code}
                        </div>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1.5">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => setToggleTarget(d)}
                        >
                          {d.status === 'disabled' ? 'فعال‌سازی' : 'غیرفعال'}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={rePairMutation.isPending}
                          onClick={() => rePairMutation.mutate(d.id)}
                        >
                          <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>جفت‌سازی مجدد</span>
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => setDiagDeviceId(d.id)}
                        >
                          <Bug className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>عیب‌یابی</span>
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

      <ConfirmDialog
        open={toggleTarget !== null}
        onOpenChange={(open) => {
          if (!open) setToggleTarget(null);
        }}
        title={toggleTarget?.status === 'disabled' ? 'فعال‌سازی دستگاه' : 'غیرفعال‌سازی دستگاه'}
        description={`آیا وضعیت دستگاه «${toggleTarget?.label ?? ''}» تغییر کند؟`}
        loading={statusMutation.isPending}
        onConfirm={() => {
          if (toggleTarget) return void statusMutation.mutateAsync(toggleTarget);
        }}
      />
    </MerchantShell>
  );
}
