'use client';
import { useId, useState, useSyncExternalStore } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { SlidersHorizontal, ChevronDown } from 'lucide-react';
import { coinIcons } from '@resid/shared/coin-icons';
import { Button } from '@/components/ui/button';
import { QueryErrorBanner } from '@/components/ui/query-state';
import { bffFetch } from '@/lib/api-client';

import { WalletEditor, type Limits, type Settings } from './crypto-wallets';

export function useCryptoOwner(merchant: string) {
  const { data } = useQuery({
    queryKey: ['auth', 'me'],
    retry: false,
    queryFn: () =>
      bffFetch<{ user: { role?: string }; memberships: { merchantId: string; role: string }[] }>(
        'auth/me',
      ),
  });
  return (
    !!merchant &&
    data?.user.role === 'owner' &&
    data.memberships.some((m) => m.merchantId === merchant && m.role === 'owner')
  );
}
const subscribe = () => () => undefined;

export function SourceSettings({ merchant }: { merchant: string }) {
  // Avoid accepting clicks before the client can handle the toggle.
  const ready = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const owner = useCryptoOwner(merchant);
  if (!merchant)
    return (
      <p className="mb-4 text-sm text-muted-foreground">
        برای تنظیم رمزارز یک فروشگاه مشخص انتخاب کنید.
      </p>
    );
  if (!owner) return null;
  return (
    <section className="mb-5 overflow-hidden rounded-2xl border border-border/80 bg-card text-sm shadow-card">
      <button
        type="button"
        disabled={!ready}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-2 p-4 font-bold transition-colors hover:bg-muted/50 disabled:cursor-wait disabled:opacity-60"
      >
        <SlidersHorizontal size={18} className="text-primary" />
        تنظیم ارز و شبکهٔ مجاز هر صرافی (فقط مالک)
        <ChevronDown
          size={16}
          className={'ms-auto transition-transform ' + (open ? 'rotate-180' : '')}
        />
      </button>
      <div id={panelId} hidden={!open}>
        <MerchantSourceOptions key={merchant} merchant={merchant} open={open} />
      </div>
    </section>
  );
}

function MerchantSourceOptions({ merchant, open }: { merchant: string; open: boolean }) {
  const [editingWallet, setEditingWallet] = useState(false);
  const [draft, setDraft] = useState<Limits & { revision: string | null }>();
  const cache = useQueryClient();
  const key = ['crypto-sources', merchant];
  const path = 'crypto-sources?merchant_id=' + encodeURIComponent(merchant);
  const query = useQuery({
    queryKey: key,
    queryFn: () => bffFetch<Settings>(path),
    enabled: open && !!merchant,
  });
  const save = useMutation({
    mutationFn: (body: Limits) =>
      bffFetch<Settings>(path, { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: (data) => {
      cache.setQueryData(key, data);
      setDraft(undefined);
    },
  });
  const selected = draft ?? query.data?.allowed;
  return (
    <div className="border-t p-4">
      {!merchant ? (
        'برای تنظیم ارزها یک فروشگاه مشخص انتخاب کنید.'
      ) : query.isError ? (
        <QueryErrorBanner
          error={query.error}
          title="دریافت تنظیمات ارز و شبکه ممکن نشد."
          onRetry={() => void query.refetch()}
        />
      ) : !query.data || !selected ? (
        'در حال دریافت…'
      ) : (
        <>
          <WalletEditor
            merchant={merchant}
            data={query.data}
            disabled={!!draft || save.isPending}
            dirty={editingWallet}
            onDirty={(value) => {
              if (value) save.reset();
              setEditingWallet(value);
            }}
          />
          {!query.data.routes.length ? (
            <p>برای شروع، حداقل یک آدرس دریافت برای یکی از مبدأها ثبت کنید.</p>
          ) : (
            <>
              <p className="mb-3 rounded-xl border border-primary/20 bg-primary/5 px-3 py-2 text-xs leading-6 text-muted-foreground">
                وجود آدرس کیف‌پول یا فعال بودن شبکه در این جدول به معنای فعال شدن رمزارز روی صفحهٔ پرداخت
                نیست؛ هر صفحهٔ پرداخت علاوه بر وضعیت «فعال»، به تأیید صریح مالک نیاز دارد.
              </p>
              <table className="w-full max-w-xl text-center">
                <thead>
                  <tr className="text-xs text-muted-foreground">
                    <th className="text-start">ارز</th>
                    <th>شبکه</th>
                    <th>ایرانی</th>
                    <th>غیرایرانی</th>
                  </tr>
                </thead>
                <tbody>
                  {query.data.routes.map(({ key: route, asset, network }) => (
                    <tr key={route} className="border-b">
                      <th className="flex items-center gap-2 py-2">
                        <span
                          className="size-6 rounded-full bg-cover"
                          style={{ backgroundImage: 'url(' + (coinIcons[asset] ?? '') + ')' }}
                        />
                        {asset}
                      </th>
                      <td>
                        <bdi className="rounded-md bg-muted px-1.5 py-1 text-[11px] font-semibold">
                          {network}
                        </bdi>
                      </td>
                      {(['iran', 'international'] as const).map((source) => (
                        <td key={source}>
                          {!query.data.available[source].includes(route) ? (
                            <span className="text-xs text-muted-foreground">بدون آدرس</span>
                          ) : (
                            <label className="flex cursor-pointer justify-center py-3">
                              <input
                                type="checkbox"
                                className="size-4 accent-primary"
                                aria-label={
                                  asset +
                                  ' ' +
                                  network +
                                  ' ' +
                                  (source === 'iran' ? 'ایرانی' : 'غیرایرانی')
                                }
                                disabled={save.isPending || editingWallet}
                                checked={selected[source].includes(route)}
                                onChange={(e) => {
                                  save.reset();
                                  setDraft({
                                    ...selected,
                                    revision: draft ? draft.revision : query.data.revision,
                                    [source]: e.target.checked
                                      ? [...selected[source], route]
                                      : selected[source].filter((a) => a !== route),
                                  });
                                }}
                              />
                            </label>
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="mt-4 flex items-center gap-3">
                <Button
                  disabled={!draft || save.isPending || editingWallet}
                  onClick={() => draft && save.mutate(draft)}
                >
                  ذخیره تنظیمات
                </Button>
                {draft && (
                  <Button
                    variant="ghost"
                    disabled={save.isPending}
                    onClick={() => {
                      setDraft(undefined);
                      save.reset();
                    }}
                  >
                    لغو تغییرات
                  </Button>
                )}
                <span role="status">
                  {save.isSuccess
                    ? 'ذخیره شد'
                    : save.isError
                      ? 'ذخیره انجام نشد. دوباره تلاش کنید.'
                      : ''}
                </span>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
