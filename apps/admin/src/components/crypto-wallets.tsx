'use client';
import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Wallet, ChevronDown, Plus, Trash2 } from 'lucide-react';
import { coinIcons } from '@resid/shared/coin-icons';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Input } from '@/components/ui/input';
import { formatAdminErrorFa } from '@/lib/admin-auth';
import { bffFetch, BffApiError } from '@/lib/api-client';

type Route = { key: string; asset: string; network: string };
export type Limits = { iran: string[]; international: string[] };
type WalletRoute = Route & {
  fixed: boolean;
  needsFeed: boolean;
  wallet?: { addresses: Limits; master?: string; decimals?: number };
};
export type Settings = {
  demo?: boolean;
  revision: string | null;
  routes: Route[];
  catalog: WalletRoute[];
  allowed: Limits;
  available: Limits;
};

const labels = { iran: 'صرافی ایرانی', international: 'صرافی غیرایرانی' };
const sources = ['iran', 'international'] as const;
const empty: Limits = { iran: [], international: [] };

function AddressList({
  source,
  addresses,
  network,
  onChange,
  readOnly,
}: {
  source: keyof Limits;
  addresses: string[];
  network: string;
  onChange: (addresses: string[]) => void;
  readOnly: boolean;
}) {
  const label = labels[source];
  return (
    <section className="min-w-0 space-y-3 rounded-xl border bg-card p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="flex items-center gap-2 font-semibold">
          {label}
          <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
            {addresses.length.toLocaleString('fa-IR')}
          </span>
        </h4>
        {!readOnly && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="gap-1 text-primary"
            aria-label={'افزودن آدرس ' + label}
            onClick={() => onChange([...addresses, ''])}
          >
            <Plus size={15} />
            افزودن آدرس
          </Button>
        )}
      </div>
      {!addresses.length && (
        <p className="rounded-lg border border-dashed px-3 py-5 text-center text-xs leading-6 text-muted-foreground">
          بدون آدرس، این شبکه برای مشتریان این مبدأ نمایش داده نمی‌شود.
        </p>
      )}
      {addresses.map((value, index) => {
        const number = (index + 1).toLocaleString('fa-IR');
        return (
          <div key={index} className="flex items-center gap-2">
            <span className="w-4 shrink-0 text-center text-xs text-muted-foreground">{number}</span>
            <Input
              required
              dir="ltr"
              spellCheck={false}
              autoComplete="off"
              maxLength={100}
              aria-label={label + '، آدرس ' + number}
              value={value}
              onChange={(event) =>
                onChange(addresses.map((item, i) => (index === i ? event.target.value : item)))
              }
              placeholder={network}
              className="min-w-0 flex-1 font-mono text-xs"
            />
            {!readOnly && (
              <Button
                size="icon"
                type="button"
                variant="ghost"
                title="حذف آدرس"
                className="size-8 shrink-0 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                aria-label={'حذف آدرس ' + number + ' ' + label}
                onClick={() => onChange(addresses.filter((_, i) => i !== index))}
              >
                <Trash2 size={16} />
              </Button>
            )}
          </div>
        );
      })}
    </section>
  );
}

export function WalletEditor({
  merchant,
  data,
  disabled,
  dirty,
  onDirty,
}: {
  merchant: string;
  data: Settings;
  disabled: boolean;
  dirty: boolean;
  onDirty: (value: boolean) => void;
}) {
  const [selected, setSelected] = useState('');
  const [open, setOpen] = useState(!data.routes.length);
  const [pendingRouteSwitch, setPendingRouteSwitch] = useState<string | null>(null);
  const [pendingWalletSave, setPendingWalletSave] = useState<{
    payload: unknown;
    description: string;
    remove: boolean;
  } | null>(null);
  const route = data.catalog.find((r) => r.key === selected) ?? data.catalog[0];
  const [draft, setDraft] = useState<{ addresses: Limits; revision: string | null }>();
  const cache = useQueryClient();
  const save = useMutation({
    mutationFn: (body: unknown) =>
      bffFetch<Settings>('crypto-wallets?merchant_id=' + encodeURIComponent(merchant), {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    onSuccess: (result) => {
      cache.setQueryData(['crypto-sources', merchant], result);
      setDraft(undefined);
      onDirty(false);
    },
  });
  if (!route) return null;
  const addresses = draft?.addresses ?? route.wallet?.addresses ?? empty;
  const all = [...addresses.iran, ...addresses.international].map((a) => a.trim());
  const remove = !all.length && !!route.wallet;
  const duplicates = new Set(all.filter(Boolean)).size !== all.filter(Boolean).length;
  const stale = draft && draft.revision !== data.revision;
  function reset() {
    setDraft(undefined);
    onDirty(false);
    save.reset();
  }
  function edit(next: Limits) {
    save.reset();
    onDirty(true);
    setDraft({ addresses: next, revision: draft ? draft.revision : data.revision });
  }
  return (
    <section className="mb-5 overflow-hidden rounded-2xl border border-border/80 bg-muted/20">
      <button
        type="button"
        className="flex w-full items-center gap-2 p-3 font-semibold"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <Wallet className="size-4 text-primary" />
        کیف پول‌های دریافت
        {dirty && (
          <span className="text-xs font-normal text-muted-foreground">تغییرات ذخیره نشده</span>
        )}
        <ChevronDown className={'ms-auto size-4 ' + (open ? 'rotate-180' : '')} />
      </button>
      <div hidden={!open} className="space-y-4 border-t p-3 sm:p-4">
        <label className="flex flex-wrap items-center gap-3 font-medium">
          ارز و شبکه
          <span className="flex items-center gap-2 rounded-lg border bg-background px-2">
            <span
              className="size-6 rounded-full bg-cover"
              style={{ backgroundImage: 'url(' + (coinIcons[route.asset] ?? '') + ')' }}
            />
            <select
              className="rounded-lg bg-background p-2"
              dir="ltr"
              value={route.key}
              disabled={save.isPending}
              onChange={(e) => {
                if (dirty) {
                  setPendingRouteSwitch(e.target.value);
                  return;
                }
                reset();
                setSelected(e.target.value);
              }}
            >
              {data.catalog.map((r) => (
                <option key={r.key} value={r.key}>
                  {r.asset} · {r.network}
                  {r.wallet ? ' ✓' : ''}
                </option>
              ))}
            </select>
          </span>
        </label>
        <p className="text-xs leading-6 text-muted-foreground">
          برای هر مبدأ به تعداد دلخواه آدرس عمومی دریافت اضافه کنید. کلید خصوصی یا عبارت بازیابی
          وارد نکنید.
        </p>
        {data.demo && (
          <p className="text-xs text-amber-500">
            دموی محلی فقط آدرس‌های ساختگی با پیشوند DEMO-ONLY- را می‌پذیرد.
          </p>
        )}
        <form
          key={route.key + (data.revision ?? '')}
          onSubmit={(e) => {
            e.preventDefault();
            if (
              route.fixed ||
              disabled ||
              save.isPending ||
              !draft ||
              stale ||
              duplicates ||
              all.some((a) => !a)
            )
              return;
            const form = new FormData(e.currentTarget);
            const description = route.asset + ' روی ' + route.network;
            setPendingWalletSave({
              description,
              remove,
              payload: {
                revision: draft.revision,
                key: route.key,
                addresses,
                ...(route.key === 'GRAM' && !remove
                  ? { master: form.get('master'), decimals: Number(form.get('decimals')) }
                  : {}),
              },
            });
          }}
        >
          <fieldset
            disabled={disabled || route.fixed || save.isPending}
            className="min-w-0 space-y-4"
          >
            <div className="grid gap-3 lg:grid-cols-2">
              {sources.map((source) => (
                <AddressList
                  key={source}
                  source={source}
                  addresses={addresses[source]}
                  network={route.network}
                  readOnly={route.fixed}
                  onChange={(list) => edit({ ...addresses, [source]: list })}
                />
              ))}
            </div>
            {route.key === 'GRAM' && !!all.length && (
              <div className="grid gap-3 sm:grid-cols-[1fr_8rem]" onChange={() => edit(addresses)}>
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
              </div>
            )}
            {duplicates && (
              <p role="alert" className="text-destructive">
                هر آدرس فقط یک بار در این شبکه قابل ثبت است.
              </p>
            )}
            {stale && (
              <p role="alert">
                تنظیمات تغییر کرده است. تغییرات خود را لغو کنید و فهرست جدید را بررسی کنید.
              </p>
            )}
            {!route.fixed && (
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="submit"
                  size="sm"
                  variant={remove ? 'destructive' : 'default'}
                  disabled={
                    !dirty ||
                    !!stale ||
                    duplicates ||
                    (!remove && !all.length) ||
                    all.some((a) => !a)
                  }
                >
                  {save.isPending
                    ? 'در حال ذخیره…'
                    : remove
                      ? 'حذف همهٔ آدرس‌های این شبکه'
                      : 'ذخیره آدرس‌ها'}
                </Button>
                {dirty && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={(e) => {
                      e.currentTarget.form?.reset();
                      reset();
                    }}
                  >
                    لغو تغییرات
                  </Button>
                )}
              </div>
            )}
          </fieldset>
        </form>
        {route.fixed && <p>این آدرس‌ها در تنظیمات سرور ثبت شده‌اند و فقط همان‌جا قابل تغییرند.</p>}
        {route.needsFeed && <p>برای فعال‌سازی گرام، منبع نرخ اختصاصی روی سرور لازم است.</p>}
        {disabled && <p>ابتدا تغییرات شبکه‌ها را ذخیره کنید.</p>}
        {save.isSuccess && (
          <p role="status" className="text-primary">
            {route.wallet
              ? 'آدرس‌ها ذخیره شدند. مبدأهای مجاز را در جدول زیر بررسی و فعال کنید.'
              : 'آدرس‌های این شبکه حذف شدند.'}
          </p>
        )}
        {save.isError && (
          <p role="alert" className="text-destructive">
            {save.error instanceof BffApiError && save.error.status === 409
              ? 'تنظیمات تغییر کرده است. صفحه را دوباره بارگیری کنید.'
              : formatAdminErrorFa(save.error)}
          </p>
        )}
      </div>

      <ConfirmDialog
        open={pendingRouteSwitch !== null}
        onOpenChange={(next) => {
          if (!next) setPendingRouteSwitch(null);
        }}
        title="کنار گذاشتن تغییرات آدرس‌ها؟"
        description="تغییرات ذخیره‌نشده برای ارز و شبکهٔ فعلی از بین می‌روند و شبکهٔ جدید نمایش داده می‌شود."
        confirmLabel="ادامه و تغییر شبکه"
        destructive
        onConfirm={() => {
          if (pendingRouteSwitch !== null) {
            reset();
            setSelected(pendingRouteSwitch);
          }
          setPendingRouteSwitch(null);
        }}
      />

      <ConfirmDialog
        open={pendingWalletSave !== null}
        onOpenChange={(next) => {
          if (!next) setPendingWalletSave(null);
        }}
        title={
          pendingWalletSave?.remove
            ? `حذف آدرس‌های ${pendingWalletSave.description}`
            : `تأیید آدرس‌های ${pendingWalletSave?.description ?? ''}`
        }
        description={
          pendingWalletSave?.remove
            ? 'با حذف همهٔ آدرس‌ها، دریافت رمزارز برای این شبکه از هر دو مبدأ متوقف می‌شود.'
            : 'آیا آدرس‌های عمومی ثبت‌شده را دقیقاً با کیف‌پول مقصد تطبیق داده‌اید؟ دریافت مبدأهای تغییرکرده تا فعال‌سازی مجدد در جدول زیر خاموش می‌شود.'
        }
        confirmLabel={pendingWalletSave?.remove ? 'حذف آدرس‌ها' : 'ذخیره آدرس‌ها'}
        destructive={Boolean(pendingWalletSave?.remove)}
        loading={save.isPending}
        onConfirm={() => {
          if (!pendingWalletSave) return;
          const payload = pendingWalletSave.payload;
          setPendingWalletSave(null);
          save.mutate(payload);
        }}
      />
    </section>
  );
}
