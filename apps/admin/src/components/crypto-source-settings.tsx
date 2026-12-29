'use client';
import { useId, useState, useSyncExternalStore } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { SlidersHorizontal, ChevronDown } from 'lucide-react';
import { coinIcons } from '@resid/shared/coin-icons';
import { Button } from '@/components/ui/button';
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
    <section className="mb-5 overflow-hidden rounded-xl border bg-card text-sm">
      <button
        type="button"
        disabled={!ready}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-2 p-4 font-bold hover:bg-muted/50 disabled:cursor-wait disabled:opacity-60"
      >
        <SlidersHorizontal size={18} className="text-primary" />
        تنظیم ارز و شبکهٔ مجاز هر صرافی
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
        'دریافت تنظیمات ممکن نشد.'
      ) : !query.data || !selected ? (
        'در حال دریافت…'
      ) : (
        <>
          <WalletEditor
            merchant={merchant}
            data={query.data}
            disabled={!!draft || save.isPending}
          />
          {!query.data.routes.length ? (
            <p>برای شروع، چهار آدرس دریافت برای یک شبکه ثبت کنید.</p>
          ) : (
            <>
              <p className="mb-3 text-xs leading-6 text-muted-foreground">
                این انتخاب‌ها برای همهٔ درگاه‌های تأییدشدهٔ همین فروشگاه اعمال می‌شوند. هر درگاه به
                تأیید جداگانهٔ مالک نیاز دارد.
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
                          <label className="flex cursor-pointer justify-center py-3">
                            <input
                              type="checkbox"
                              className="size-4 accent-emerald-600"
                              aria-label={
                                asset +
                                ' ' +
                                network +
                                ' ' +
                                (source === 'iran' ? 'ایرانی' : 'غیرایرانی')
                              }
                              disabled={save.isPending}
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
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="mt-4 flex items-center gap-3">
                <Button
                  disabled={!draft || save.isPending}
                  onClick={() => draft && save.mutate(draft)}
                >
                  ذخیره تنظیمات
                </Button>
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
