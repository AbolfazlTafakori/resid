'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Save } from 'lucide-react';
import { useParams } from 'next/navigation';
import * as React from 'react';
import { toast } from 'sonner';
import { AdminShell } from '@/components/admin-shell';
import { MerchantTabs } from '@/components/merchant-tabs';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { CopyButton } from '@/components/ui/copy-button';
import { Input, Label, Select, Textarea } from '@/components/ui/input';
import { ReadOnlyRoleBanner } from '@/components/ui/query-state';
import { formatAdminErrorFa, useAdminPermissions } from '@/lib/admin-auth';
import { bffFetch } from '@/lib/api-client';
import { normalizeInputDigits } from '@/lib/format';

interface MerchantDetail {
  id: string;
  name: string;
  plan_id?: string | null;
  webhook_url: string | null;
  settings: {
    rateLimitPerMin?: number;
    orderTtlMinutes?: number;
    cooldownMinutes?: number;
    allowedNotificationPackages?: string[];
    exposeCardHolder?: boolean;
    exposeCardNumber?: boolean;
    hidePoweredBy?: boolean;
    supportTelegram?: string | null;
    supportPhone?: string | null;
  };
}

interface PlanOption {
  id: string;
  name: string;
  display_name_fa: string;
  fee_percent: string;
}

export default function MerchantSettingsPage() {
  const { id } = useParams<{ id: string }>();
  const qc = useQueryClient();
  const { canOperate, isOwner, isSupportOnly } = useAdminPermissions(id);

  const merchantQuery = useQuery({
    queryKey: ['merchant', id],
    queryFn: () => bffFetch<MerchantDetail>(`merchants/${id}`),
  });

  const plansQuery = useQuery({
    queryKey: ['plans'],
    queryFn: () => bffFetch<{ items: PlanOption[] }>('plans'),
  });

  const [selectedPlanId, setSelectedPlanId] = React.useState('');

  const [name, setName] = React.useState('');
  const [webhookUrl, setWebhookUrl] = React.useState('');
  const [rateLimit, setRateLimit] = React.useState('60');
  const [ttlMin, setTtlMin] = React.useState('15');
  const [cooldownMin, setCooldownMin] = React.useState('45');
  const [packagesText, setPackagesText] = React.useState('');
  const [exposeHolder, setExposeHolder] = React.useState(true);
  const [exposeNumber, setExposeNumber] = React.useState(true);
  const [hidePoweredBy, setHidePoweredBy] = React.useState(false);
  const [supportTelegram, setSupportTelegram] = React.useState('');
  const [supportPhone, setSupportPhone] = React.useState('');
  const [rotatedSecret, setRotatedSecret] = React.useState<string | null>(null);
  const [rotateConfirmOpen, setRotateConfirmOpen] = React.useState(false);

  React.useEffect(() => {
    const d = merchantQuery.data;
    if (!d) return;
    setName(d.name);
    setSelectedPlanId(d.plan_id ?? '');
    setWebhookUrl(d.webhook_url ?? '');
    setRateLimit(String(d.settings.rateLimitPerMin ?? 60));
    setTtlMin(String(d.settings.orderTtlMinutes ?? 15));
    setCooldownMin(String(d.settings.cooldownMinutes ?? 45));
    setPackagesText((d.settings.allowedNotificationPackages ?? []).join('\n'));
    setExposeHolder(d.settings.exposeCardHolder !== false);
    setExposeNumber(d.settings.exposeCardNumber !== false);
    setHidePoweredBy(Boolean(d.settings.hidePoweredBy));
    setSupportTelegram(d.settings.supportTelegram ?? '');
    setSupportPhone(d.settings.supportPhone ?? '');
  }, [merchantQuery.data]);

  const saveMutation = useMutation({
    mutationFn: (rotateSecret: boolean) =>
      bffFetch<{ webhook_secret?: string }>(`merchants/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: name.trim(),
          webhook_url: webhookUrl.trim() || null,
          rotate_webhook_secret: rotateSecret,
          settings: {
            rateLimitPerMin: Number(normalizeInputDigits(rateLimit)),
            orderTtlMinutes: Number(normalizeInputDigits(ttlMin)),
            cooldownMinutes: Number(normalizeInputDigits(cooldownMin)),
            allowedNotificationPackages: packagesText
              .split('\n')
              .map((s) => s.trim())
              .filter(Boolean),
            exposeCardHolder: exposeHolder,
            exposeCardNumber: exposeNumber,
            hidePoweredBy,
            supportTelegram: supportTelegram.trim() || null,
            supportPhone: supportPhone.trim() || null,
          },
        }),
      }),
    onSuccess: (res, rotateSecret) => {
      if (res.webhook_secret) {
        setRotatedSecret(res.webhook_secret);
      }
      setRotateConfirmOpen(false);
      toast.success(
        rotateSecret ? 'کلید امضای وب‌هوک چرخش یافت' : 'تنظیمات فروشنده ذخیره شد',
      );
      void qc.invalidateQueries({ queryKey: ['merchant', id] });
    },
    onError: (err) => toast.error(err.message),
  });

  const planMutation = useMutation({
    mutationFn: (planId: string) =>
      bffFetch(`merchants/${id}/plan`, {
        method: 'PATCH',
        body: JSON.stringify({ plan_id: planId || null }),
      }),
    onSuccess: () => {
      toast.success('پلن فروشنده به‌روزرسانی شد');
      void qc.invalidateQueries({ queryKey: ['merchant', id] });
      void qc.invalidateQueries({ queryKey: ['plans'] });
    },
    onError: (err) => toast.error(formatAdminErrorFa(err)),
  });

  return (
    <AdminShell title="تنظیمات فروشنده">
      <MerchantTabs merchantId={id} />
      {isSupportOnly && <ReadOnlyRoleBanner />}

      <Card className="mb-6 max-w-2xl">
        <CardHeader>
          <CardTitle>پلن و سقف مبالغ</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-[220px] flex-1 space-y-1.5">
              <Label htmlFor="ms-plan">پلن فعال</Label>
              <Select
                id="ms-plan"
                className="text-xs"
                value={selectedPlanId}
                onChange={(e) => setSelectedPlanId(e.target.value)}
              >
                <option value="">پیش‌فرض سیستم (Starter)</option>
                {(plansQuery.data?.items ?? []).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.display_name_fa} ({p.name}) — کارمزد {p.fee_percent}%
                  </option>
                ))}
              </Select>
            </div>
            <Button
              type="button"
              disabled={!isOwner || planMutation.isPending}
              onClick={() => planMutation.mutate(selectedPlanId)}
            >
              {isOwner ? 'ذخیره پلن' : 'فقط مالک سامانه'}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card className="max-w-2xl">
        <CardHeader>
          <CardTitle>پیکربندی درگاه و وب‌هوک</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              saveMutation.mutate(false);
            }}
          >
            <div className="space-y-1.5">
              <Label htmlFor="ms-name">نام فروشگاه</Label>
              <Input id="ms-name" required value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ms-webhook">آدرس وب‌هوک</Label>
              <Input
                id="ms-webhook"
                dir="ltr"
                type="url"
                value={webhookUrl}
                onChange={(e) => setWebhookUrl(e.target.value)}
                className="font-mono text-xs"
              />
            </div>
            <div className="grid gap-3 md:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="ms-rl">محدودیت درخواست (در دقیقه)</Label>
                <Input
                  id="ms-rl"
                  dir="ltr"
                  value={rateLimit}
                  onChange={(e) => setRateLimit(e.target.value)}
                  className="font-mono"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ms-ttl">مهلت پرداخت (دقیقه)</Label>
                <Input
                  id="ms-ttl"
                  dir="ltr"
                  value={ttlMin}
                  onChange={(e) => setTtlMin(e.target.value)}
                  className="font-mono"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ms-cd">دوره کول‌داون (دقیقه)</Label>
                <Input
                  id="ms-cd"
                  dir="ltr"
                  value={cooldownMin}
                  onChange={(e) => setCooldownMin(e.target.value)}
                  className="font-mono"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ms-pkgs">پکیج‌های مجاز اپلیکیشن‌های بانکی (هر خط یک پکیج)</Label>
              <Textarea
                id="ms-pkgs"
                dir="ltr"
                rows={5}
                value={packagesText}
                onChange={(e) => setPackagesText(e.target.value)}
                className="font-mono text-xs"
              />
            </div>

            <div className="space-y-3 rounded-lg border bg-muted/30 p-3.5">
              <div className="text-xs font-semibold">تنظیمات صفحه پرداخت عمومی (Checkout)</div>
              <div className="grid gap-3 md:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="ms-tg">پشتیبانی تلگرام</Label>
                  <Input
                    id="ms-tg"
                    dir="ltr"
                    placeholder="@support_id"
                    value={supportTelegram}
                    onChange={(e) => setSupportTelegram(e.target.value)}
                    className="font-mono text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="ms-phone">شماره تماس پشتیبانی</Label>
                  <Input
                    id="ms-phone"
                    dir="ltr"
                    placeholder="02188001234"
                    value={supportPhone}
                    onChange={(e) => setSupportPhone(e.target.value)}
                    className="font-mono text-xs"
                  />
                </div>
              </div>
              <div className="flex flex-wrap gap-4 text-xs">
                <label className="inline-flex cursor-pointer items-center gap-2">
                  <input type="checkbox" checked={exposeNumber} onChange={(e) => setExposeNumber(e.target.checked)} />
                  <span>نمایش شماره کارت کامل 16 رقمی در صفحه پرداخت</span>
                </label>
                <label className="inline-flex cursor-pointer items-center gap-2">
                  <input type="checkbox" checked={exposeHolder} onChange={(e) => setExposeHolder(e.target.checked)} />
                  <span>نمایش نام دارنده کارت در صفحه پرداخت</span>
                </label>
                <label className="inline-flex cursor-pointer items-center gap-2">
                  <input type="checkbox" checked={hidePoweredBy} onChange={(e) => setHidePoweredBy(e.target.checked)} />
                  <span>مخفی کردن نشان «قدرت‌گرفته از رسید»</span>
                </label>
              </div>
            </div>

            {rotatedSecret && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-100">
                <div>
                  کلید جدید وب‌هوک (فقط همین یک‌بار نمایش داده می‌شود):{' '}
                  <bdi dir="ltr" className="font-mono font-semibold">{rotatedSecret}</bdi>
                </div>
                <div className="flex items-center gap-1.5">
                  <CopyButton value={rotatedSecret} label="کپی کلید" toastMessage="کلید جدید وب‌هوک کپی شد" />
                  <Button type="button" size="sm" variant="ghost" onClick={() => setRotatedSecret(null)}>
                    بستن و پاک‌کردن
                  </Button>
                </div>
              </div>
            )}

            {canOperate && (
              <div className="flex flex-wrap gap-3">
                <Button type="submit" disabled={saveMutation.isPending}>
                  <Save className="h-4 w-4" aria-hidden="true" />
                  <span>ذخیره تنظیمات</span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setRotateConfirmOpen(true)}
                  disabled={saveMutation.isPending}
                >
                  چرخش کلید امضای وب‌هوک
                </Button>
              </div>
            )}
          </form>
        </CardContent>
      </Card>

      <ConfirmDialog
        open={rotateConfirmOpen}
        onOpenChange={setRotateConfirmOpen}
        title="چرخش کلید امضای وب‌هوک"
        description="کلید امضای فعلی بلافاصله جایگزین می‌شود و سرور فروشگاه باید با کلید جدید امضای `X-Resid-Signature` را بررسی کند."
        confirmLabel="بله، چرخش انجام شود"
        loading={saveMutation.isPending}
        onConfirm={() => void saveMutation.mutateAsync(true)}
      />
    </AdminShell>
  );
}
