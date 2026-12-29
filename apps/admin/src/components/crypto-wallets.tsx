'use client';
import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Wallet, ChevronDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { bffFetch, BffApiError } from '@/lib/api-client';

type Route = { key: string; asset: string; network: string };
export type Limits = { iran: string[]; international: string[] };
type WalletRoute = Route & {
  fixed: boolean;
  needsFeed: boolean;
  wallet?: { addresses: string[]; master?: string; decimals?: number };
};
export type Settings = {
  demo?: boolean;
  revision: string | null;
  routes: Route[];
  catalog: WalletRoute[];
  allowed: Limits;
};

export function WalletEditor({
  merchant,
  data,
  disabled,
}: {
  merchant: string;
  data: Settings;
  disabled: boolean;
}) {
  const [selected, setSelected] = useState('');
  const [open, setOpen] = useState(!data.routes.length);
  const route = data.catalog.find((r) => r.key === selected) ?? data.catalog[0];
  const cache = useQueryClient();
  const save = useMutation({
    mutationFn: (body: unknown) =>
      bffFetch<Settings>('crypto-wallets?merchant_id=' + encodeURIComponent(merchant), {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    onSuccess: (result) => cache.setQueryData(['crypto-sources', merchant], result),
  });
  if (!route) return null;
  return (
    <section className="mb-4 max-w-xl rounded-xl border bg-muted/20">
      <button
        type="button"
        className="flex w-full items-center gap-2 p-3 font-semibold"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <Wallet className="size-4 text-primary" />
        کیف پول‌های دریافت
        <ChevronDown className={'ms-auto size-4 ' + (open ? 'rotate-180' : '')} />
      </button>
      <div hidden={!open} className="space-y-3 border-t p-3">
        <label className="flex items-center justify-between gap-2">
          ارز و شبکه
          <select
            className="rounded-lg border bg-background p-2"
            dir="ltr"
            value={route.key}
            disabled={save.isPending}
            onChange={(e) => {
              setSelected(e.target.value);
              save.reset();
            }}
          >
            {data.catalog.map((r) => (
              <option key={r.key} value={r.key}>
                {r.asset} · {r.network}
                {r.wallet ? ' ✓' : ''}
              </option>
            ))}
          </select>
        </label>
        <p className="text-xs leading-6 text-muted-foreground">
          فقط آدرس عمومی دریافت روی شبکهٔ انتخابی را وارد کنید. کلید خصوصی یا عبارت بازیابی وارد
          نکنید.
        </p>
        {data.demo && (
          <p className="text-xs text-amber-500">
            دموی محلی فقط آدرس‌های ساختگی با پیشوند DEMO-ONLY- را می‌پذیرد.
          </p>
        )}
        <form
          className="space-y-3"
          key={route.key + (data.revision ?? '')}
          onSubmit={(e) => {
            e.preventDefault();
            if (route.fixed || disabled || save.isPending) return;
            const form = new FormData(e.currentTarget);
            const addresses = form
              .getAll('address')
              .map((v) => (typeof v === 'string' ? v.trim() : ''));
            if (
              !window.confirm(
                'چهار آدرس ' +
                  route.asset +
                  ' روی ' +
                  route.network +
                  ' را با کیف پول تطبیق داده‌اید؟ با ذخیره، دریافت روی این شبکه برای هر دو مبدأ خاموش می‌شود.',
              )
            )
              return;
            save.mutate({
              revision: data.revision,
              key: route.key,
              addresses,
              ...(route.key === 'GRAM'
                ? { master: form.get('master'), decimals: Number(form.get('decimals')) }
                : {}),
            });
          }}
        >
          <fieldset disabled={disabled || route.fixed || save.isPending} className="space-y-3">
            {['صرافی ایرانی', 'صرافی غیرایرانی'].map((source, i) => (
              <div key={source} className="space-y-1.5">
                <p className="text-xs font-semibold">{source}</p>
                {[0, 1].map((n) => {
                  const slot = i * 2 + n;
                  return (
                    <label key={slot} className="flex items-center gap-2">
                      <span className="w-5 text-center text-xs text-muted-foreground">
                        {(slot + 1).toLocaleString('fa-IR')}
                      </span>
                      <Input
                        required
                        dir="ltr"
                        autoComplete="off"
                        spellCheck={false}
                        aria-label={source + ' آدرس ' + String(slot + 1)}
                        name="address"
                        maxLength={100}
                        defaultValue={route.wallet?.addresses[slot] ?? ''}
                        placeholder={route.network}
                        className="min-w-0 font-mono text-xs"
                      />
                    </label>
                  );
                })}
              </div>
            ))}
            {route.key === 'GRAM' && (
              <>
                <label>
                  قرارداد اصلی جتون
                  <Input name="master" required dir="ltr" defaultValue={route.wallet?.master} />
                </label>
                <label>
                  رقم اعشار
                  <Input
                    name="decimals"
                    type="number"
                    min={1}
                    max={18}
                    required
                    defaultValue={route.wallet?.decimals}
                  />
                </label>
              </>
            )}
            {!route.fixed && (
              <Button type="submit" variant="outline" size="sm">
                ذخیره چهار آدرس
              </Button>
            )}
          </fieldset>
        </form>
        {route.fixed && <p>این آدرس‌ها در تنظیمات سرور ثبت شده‌اند و فقط همان‌جا قابل تغییرند.</p>}
        {route.needsFeed && <p>برای فعال‌سازی گرام، منبع نرخ اختصاصی روی سرور لازم است.</p>}
        {disabled && <p>ابتدا تغییرات شبکه‌ها را ذخیره کنید.</p>}
        {save.isSuccess && (
          <p role="status" className="text-primary">
            آدرس‌ها ذخیره شدند. مبدأهای مجاز را پایین انتخاب و ذخیره کنید.
          </p>
        )}
        {save.isError && (
          <p role="alert" className="text-destructive">
            {save.error instanceof BffApiError && save.error.status === 409
              ? 'تنظیمات تغییر کرده است. صفحه را دوباره بارگیری کنید.'
              : 'ذخیره انجام نشد. شبکه و چهار آدرس معتبر و مجزا را بررسی کنید.'}
          </p>
        )}
      </div>
    </section>
  );
}
