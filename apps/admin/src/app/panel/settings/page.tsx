'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Save } from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { MerchantShell } from '@/components/merchant-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { CopyButton } from '@/components/ui/copy-button';
import { Input, Label, Textarea } from '@/components/ui/input';
import { merchantBffFetch } from '@/lib/api-client';
import { formatRial, formatToman, normalizeInputDigits, toPersianDigits } from '@/lib/format';

interface PortalSettingsResponse {
  merchant_id: string;
  name: string;
  slug: string;
  has_webhook_secret: boolean;
  settings: {
    callbackUrl?: string | null;
    callbackButtonText?: string | null;
    successText?: string | null;
    supportUrl?: string | null;
    supportTelegram?: string | null;
    supportPhone?: string | null;
    maxAutoConfirmRial?: number | null;
    orderTtlMinutes?: number;
    cooldownMinutes?: number;
    exposeCardHolder?: boolean;
    exposeCardNumber?: boolean;
  };
  effective_auto_confirm_limit_rial: number | null;
  plan?: {
    name: string;
    display_name_fa: string;
    fee_percent: string;
    min_amount_rial: number;
    max_amount_rial: number | null;
    auto_confirm_limit_rial: number | null;
  } | null;
  settlement?: {
    paid_count: number;
    gross_rial: number;
    fee_rial: number;
    net_rial: number;
  } | null;
}

export default function MerchantSettingsSelfPage() {
  const qc = useQueryClient();
  const [name, setName] = React.useState('');
  const [callbackUrl, setCallbackUrl] = React.useState('');
  const [callbackBtnText, setCallbackBtnText] = React.useState('');
  const [successText, setSuccessText] = React.useState('');
  const [supportUrl, setSupportUrl] = React.useState('');
  const [supportTelegram, setSupportTelegram] = React.useState('');
  const [supportPhone, setSupportPhone] = React.useState('');
  const [maxAutoRial, setMaxAutoRial] = React.useState('');
  const [ttlMin, setTtlMin] = React.useState('15');
  const [cooldownMin, setCooldownMin] = React.useState('45');
  const [exposeNumber, setExposeNumber] = React.useState(true);
  const [exposeHolder, setExposeHolder] = React.useState(false);
  const [rotateOpen, setRotateOpen] = React.useState(false);
  const [rotatedSecret, setRotatedSecret] = React.useState<string | null>(null);

  const settingsQuery = useQuery({
    queryKey: ['merchant-portal', 'settings'],
    queryFn: () => merchantBffFetch<PortalSettingsResponse>('settings'),
  });

  React.useEffect(() => {
    const d = settingsQuery.data;
    if (!d) return;
    setName(d.name);
    setCallbackUrl(d.settings.callbackUrl ?? '');
    setCallbackBtnText(d.settings.callbackButtonText ?? '');
    setSuccessText(d.settings.successText ?? '');
    setSupportUrl(d.settings.supportUrl ?? '');
    setSupportTelegram(d.settings.supportTelegram ?? '');
    setSupportPhone(d.settings.supportPhone ?? '');
    setMaxAutoRial(
      d.settings.maxAutoConfirmRial !== null && d.settings.maxAutoConfirmRial !== undefined
        ? String(d.settings.maxAutoConfirmRial)
        : '',
    );
    setTtlMin(String(d.settings.orderTtlMinutes ?? 15));
    setCooldownMin(String(d.settings.cooldownMinutes ?? 45));
    setExposeNumber(d.settings.exposeCardNumber !== false);
    setExposeHolder(Boolean(d.settings.exposeCardHolder));
  }, [settingsQuery.data]);

  const saveMutation = useMutation({
    mutationFn: (rotateSecret: boolean) => {
      const limitStr = normalizeInputDigits(maxAutoRial).trim();
      return merchantBffFetch<PortalSettingsResponse & { webhook_secret?: string }>('settings', {
        method: 'PATCH',
        body: JSON.stringify({
          name: name.trim(),
          callback_url: callbackUrl.trim() || null,
          callback_button_text: callbackBtnText.trim() || null,
          success_text: successText.trim() || null,
          support_url: supportUrl.trim() || null,
          support_telegram: supportTelegram.trim() || null,
          support_phone: supportPhone.trim() || null,
          max_auto_confirm_rial: limitStr ? Number(limitStr) : null,
          order_ttl_minutes: Number(normalizeInputDigits(ttlMin)),
          cooldown_minutes: Number(normalizeInputDigits(cooldownMin)),
          expose_card_number: exposeNumber,
          expose_card_holder: exposeHolder,
          ...(rotateSecret ? { rotate_webhook_secret: true } : {}),
        }),
      });
    },
    onSuccess: (res, rotateSecret) => {
      if (res.webhook_secret) setRotatedSecret(res.webhook_secret);
      setRotateOpen(false);
      toast.success(rotateSecret ? 'کلید امضای جدید صادر شد' : 'تنظیمات ذخیره شد');
      void qc.invalidateQueries({ queryKey: ['merchant-portal', 'settings'] });
    },
    onError: (err) => toast.error(err.message),
  });

  const data = settingsQuery.data;

  return (
    <MerchantShell
      title="تنظیمات فروشگاه و بازگشت کاربر"
      subtitle="نشانی بازگشت امضاشده، پشتیبانی خریدار، سقف تایید خودکار و خلاصه پلن فعلی"
    >
      {data?.plan && (
        <Card className="mb-6">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">پلن فعلی و وضعیت تسویه (فقط خواندنی)</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-md border p-3">
              <div className="text-muted-foreground">پلن</div>
              <div className="mt-1 font-semibold">
                {data.plan.display_name_fa}{' '}
                <Badge variant="outline">{toPersianDigits(data.plan.fee_percent)}%</Badge>
              </div>
            </div>
            <div className="rounded-md border p-3 tabular-nums">
              <div className="text-muted-foreground">سقف تایید خودکار موثر</div>
              <div className="mt-1 font-semibold">
                {data.effective_auto_confirm_limit_rial !== null
                  ? formatToman(data.effective_auto_confirm_limit_rial)
                  : 'نامحدود'}
              </div>
            </div>
            <div className="rounded-md border p-3 tabular-nums">
              <div className="text-muted-foreground">فروش تاییدشده کل</div>
              <div className="mt-1 font-semibold">
                {data.settlement ? formatRial(data.settlement.gross_rial) : '۰ ریال'}
              </div>
            </div>
            <div className="rounded-md border p-3 tabular-nums">
              <div className="text-muted-foreground">خالص پس از کارمزد گزارشی</div>
              <div className="mt-1 font-semibold text-emerald-700 dark:text-emerald-400">
                {data.settlement ? formatRial(data.settlement.net_rial) : '۰ ریال'}
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      <Card className="max-w-3xl">
        <CardHeader>
          <CardTitle className="text-base">پیکربندی عمومی و بازگشت (Callback)</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              saveMutation.mutate(false);
            }}
          >
            <div className="grid gap-3 md:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="ps-name">نام فروشگاه</Label>
                <Input id="ps-name" required value={name} onChange={(e) => setName(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ps-cb">آدرس بازگشت پیش‌فرض (Callback URL)</Label>
                <Input
                  id="ps-cb"
                  dir="ltr"
                  type="url"
                  placeholder="https://shop.ir/resid/callback"
                  value={callbackUrl}
                  onChange={(e) => setCallbackUrl(e.target.value)}
                  className="font-mono text-xs"
                />
              </div>
            </div>

            <div className="grid gap-3 md:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="ps-btn">متن دکمه بازگشت به فروشگاه</Label>
                <Input
                  id="ps-btn"
                  placeholder="بازگشت به فروشگاه"
                  value={callbackBtnText}
                  onChange={(e) => setCallbackBtnText(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ps-sup-url">لینک پشتیبانی عمومی (اختیاری)</Label>
                <Input
                  id="ps-sup-url"
                  dir="ltr"
                  type="url"
                  placeholder="https://t.me/shop_support"
                  value={supportUrl}
                  onChange={(e) => setSupportUrl(e.target.value)}
                  className="font-mono text-xs"
                />
              </div>
            </div>

            <div className="grid gap-3 md:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="ps-tg">آیدی تلگرام پشتیبانی</Label>
                <Input
                  id="ps-tg"
                  dir="ltr"
                  value={supportTelegram}
                  onChange={(e) => setSupportTelegram(e.target.value)}
                  className="font-mono text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ps-phone">تلفن پشتیبانی</Label>
                <Input
                  id="ps-phone"
                  dir="ltr"
                  value={supportPhone}
                  onChange={(e) => setSupportPhone(e.target.value)}
                  className="font-mono text-xs"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ps-succ">پیام پس از پرداخت موفق</Label>
              <Textarea
                id="ps-succ"
                rows={2}
                value={successText}
                onChange={(e) => setSuccessText(e.target.value)}
              />
            </div>

            <div className="grid gap-3 md:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="ps-limit">سقف تایید خودکار دلخواه (ریال)</Label>
                <Input
                  id="ps-limit"
                  dir="ltr"
                  placeholder="محدود به پلن"
                  value={maxAutoRial}
                  onChange={(e) => setMaxAutoRial(e.target.value)}
                  className="font-mono text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ps-ttl">مهلت پرداخت (دقیقه)</Label>
                <Input
                  id="ps-ttl"
                  dir="ltr"
                  value={ttlMin}
                  onChange={(e) => setTtlMin(e.target.value)}
                  className="font-mono text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ps-cd">کول‌داون (دقیقه)</Label>
                <Input
                  id="ps-cd"
                  dir="ltr"
                  value={cooldownMin}
                  onChange={(e) => setCooldownMin(e.target.value)}
                  className="font-mono text-xs"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-4 text-xs">
              <label className="inline-flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={exposeNumber}
                  onChange={(e) => setExposeNumber(e.target.checked)}
                />
                <span>نمایش شماره کارت کامل در صفحه پرداخت</span>
              </label>
              <label className="inline-flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={exposeHolder}
                  onChange={(e) => setExposeHolder(e.target.checked)}
                />
                <span>نمایش نام دارنده کارت</span>
              </label>
            </div>

            {rotatedSecret && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-emerald-300 bg-emerald-50 p-3 text-xs">
                <div>
                  کلید جدید امضای وب‌هوک و بازگشت:{' '}
                  <code dir="ltr" className="font-mono font-semibold">{rotatedSecret}</code>
                </div>
                <CopyButton value={rotatedSecret} label="کپی کلید" toastMessage="کلید جدید کپی شد" />
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={saveMutation.isPending}>
                <Save className="h-4 w-4" aria-hidden="true" />
                <span>ذخیره تنظیمات</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={saveMutation.isPending}
                onClick={() => setRotateOpen(true)}
              >
                چرخش کلید امضای وب‌هوک / بازگشت
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <ConfirmDialog
        open={rotateOpen}
        onOpenChange={setRotateOpen}
        title="چرخش کلید امضای وب‌هوک و بازگشت"
        description="پس از چرخش، سرور فروشگاه باید امضاهای جدید را با کلید جدید بررسی کند."
        confirmLabel="بله، کلید جدید صادر شود"
        loading={saveMutation.isPending}
        onConfirm={() => void saveMutation.mutateAsync(true)}
      />
    </MerchantShell>
  );
}
