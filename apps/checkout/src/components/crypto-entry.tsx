'use client';
import { PaymentPicker } from './payment-picker';
import { coinIcons } from '@resid/shared/coin-icons';
import { useEffect, useState } from 'react';
import type { PublicPaymentPage } from '@/lib/api';

const networkInfo: Record<string, { icon: string; label: string }> = {
  TRC20: { icon: 'TRX', label: 'ترون' },
  ERC20: { icon: 'ETH', label: 'اتریوم' },
  BEP20: { icon: 'BNB', label: 'BNB Chain' },
};

type Quote = {
  master?: string;
  id: string;
  amount: string;
  address: string;
  network: string;
  asset: string;
  expires_at: string;
  rate_rial: string;
  provider?: 'nobitex' | 'custom';
  timestamp_ms?: number;
  gross_rial: string;
};
const field =
  'w-full rounded-xl border border-input bg-muted/50 p-3 text-sm focus:ring-2 focus:ring-primary';
type MarketPrice = {
  asset: string;
  rate_rial: string;
  timestamp_ms: number;
  provider: 'nobitex' | 'custom';
};

function LiveRate({ id, asset, source }: { id: string; asset: string; source: string }) {
  const [price, setPrice] = useState<MarketPrice | null>();
  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    let expiry: ReturnType<typeof setTimeout>;
    const url =
      '/v1/public/payment-pages/' +
      encodeURIComponent(id) +
      '/crypto/rate?' +
      new URLSearchParams({ asset, source }).toString();
    async function load() {
      try {
        const res = await fetch(url, { signal: controller.signal, cache: 'no-store' });
        if (!res.ok) throw new Error('No price');
        const p = (await res.json()) as MarketPrice;
        if (controller.signal.aborted) return;
        if (
          p.asset !== asset ||
          !/^[1-9]\d*$/.test(p.rate_rial) ||
          !Number.isSafeInteger(p.timestamp_ms)
        )
          throw new Error('Invalid price');
        setPrice(p);
        clearTimeout(expiry);
        const serverTime = Date.parse(res.headers.get('date') ?? '');
        const remaining =
          120000 + p.timestamp_ms - (Number.isFinite(serverTime) ? serverTime : Date.now());
        expiry = setTimeout(() => setPrice(null), Math.max(0, remaining));
      } catch {
        if (!controller.signal.aborted) setPrice(null);
      } finally {
        if (!controller.signal.aborted) timer = setTimeout(() => void load(), 15000);
      }
    }
    void load();
    return () => {
      controller.abort();
      clearTimeout(timer);
      clearTimeout(expiry);
    };
  }, [id, asset, source]);
  return (
    <div className="rounded-xl border border-border bg-muted/40 px-3 py-2.5 text-xs" role="status">
      {price ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>
              {price.provider === 'nobitex' ? 'نرخ خرید نوبیتکس' : 'نرخ تبدیل'} · <bdi>{asset}</bdi>
            </span>
            <strong className="text-sm">
              {Number(price.rate_rial).toLocaleString('fa-IR')} ریال
            </strong>
          </div>
          <div className="mt-1 flex flex-wrap justify-between gap-1 text-muted-foreground">
            <span>
              به‌روزرسانی{' '}
              {new Date(price.timestamp_ms).toLocaleTimeString('fa-IR', {
                timeZone: 'Asia/Tehran',
                hour12: false,
              })}{' '}
              تهران
            </span>
            <span>نرخ نهایی هنگام ثبت محاسبه می‌شود.</span>
          </div>
        </>
      ) : price === null ? (
        'نرخ تازه در دسترس نیست. دریافت نرخ خودکار تکرار می‌شود.'
      ) : (
        'در حال دریافت نرخ لحظه‌ای…'
      )}
    </div>
  );
}

export function CryptoEntry({
  page,
  amount,
  ready,
  setLocked,
}: {
  page: PublicPaymentPage;
  amount: number;
  ready: boolean;
  setLocked: (v: boolean) => void;
}) {
  const [asset, setAsset] = useState('');
  const [source, setSource] = useState('');
  const options = page.crypto ?? [];
  const sources = ['iran', 'international']
    .filter((key) => options.some((o) => o.sources?.includes(key)))
    .map((key) => ({ key }));
  const [pickedNetwork, setPickedNetwork] = useState('');
  const available = options.filter((o) => o.sources?.includes(source));
  const currencies = Array.from(new Set(available.map((o) => o.asset)), (key) => {
    const networks = available.filter((o) => o.asset === key);
    return {
      key,
      network:
        networks.length > 1
          ? networks.length.toLocaleString('fa-IR') + ' شبکه'
          : networks[0]?.network,
    };
  });
  const networks = available.filter((o) => o.asset === asset).map((o) => o.network);
  const network = networks.length === 1 ? networks[0] : networks.find((n) => n === pickedNetwork);
  const [quote, setQuote] = useState<Quote>();
  const [recover, setRecover] = useState(false);
  const [reference, setReference] = useState('');
  const checking = !!quote || recover;
  const [txid, setTxid] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [expired, setExpired] = useState(false);
  useEffect(() => {
    if (!quote) return;
    const t = setTimeout(
      () => setExpired(true),
      Math.max(0, Date.parse(quote.expires_at) - Date.now()),
    );
    return () => clearTimeout(t);
  }, [quote]);
  async function submit() {
    setBusy(true);
    setLocked(true);
    setMessage('');
    try {
      const res = await fetch(
        '/v1/public/payment-pages/' +
          encodeURIComponent(page.id) +
          '/crypto/' +
          (checking ? 'claim' : 'quote'),
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(
            checking
              ? { id: quote?.id ?? reference, txid }
              : { amount_rial: amount, asset, source, network },
          ),
        },
      );
      if (!res.ok) {
        if (!quote) setLocked(false);
        setMessage(
          res.status === 429
            ? 'کمی صبر کنید و دوباره تلاش کنید.'
            : checking
              ? 'شناسه را بررسی کنید و دوباره تلاش کنید. واریز مجدد نکنید.'
              : res.status === 503
                ? 'نرخ تازه در دسترس نیست. کمی بعد دوباره تلاش کنید.'
                : 'دریافت نرخ یا مبلغ یکتا ممکن نشد. دوباره تلاش کنید.',
        );
        return;
      }
      const data: unknown = await res.json();
      if (!quote) setLocked(false);
      if (!checking) {
        setLocked(true);
        setQuote(data as Quote);
        return;
      }
      const labels: Record<string, string> = {
        review: 'واریز روی شبکه تأیید شد و در صف بررسی منشأ است.',
        approved: 'واریز تأیید شد.',
        held: 'واریز متوقف شده است. با پشتیبانی تماس بگیرید.',
        unconfirmed:
          'هنوز تطبیق قطعی انجام نشده است. پس از تأیید شبکه همین شناسه را دوباره بررسی کنید. واریز مجدد نکنید.',
      };
      setMessage(labels[(data as { status: string }).status] ?? 'وضعیت نامشخص');
    } catch {
      if (!quote) setLocked(false);
      setMessage('ارتباط برقرار نشد. دوباره تلاش کنید.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="space-y-3 text-sm leading-6">
      {!quote && (
        <button
          type="button"
          className="block text-xs font-medium text-primary hover:underline"
          disabled={busy}
          onClick={() => {
            setRecover(!recover);
            setMessage('');
          }}
        >
          {recover ? 'درخواست جدید' : 'قبلاً پرداخت کرده‌اید؟ پیگیری واریز'}
        </button>
      )}
      {recover ? (
        <>
          <input
            placeholder="شناسه پیگیری"
            dir="ltr"
            className={field}
            value={reference}
            onChange={(e) => setReference(e.target.value.trim())}
          />
          <input
            placeholder="TXID"
            dir="ltr"
            className={field}
            value={txid}
            onChange={(e) => setTxid(e.target.value.trim())}
          />
        </>
      ) : !quote ? (
        <>
          <PaymentPicker
            label="صرافی مبدأ را انتخاب کنید"
            items={sources}
            value={source}
            disabled={busy}
            onChange={(next) => {
              if (next !== source) {
                setSource(next);
                setAsset('');
                setPickedNetwork('');
                setMessage('');
              }
            }}
          />
          {source && (
            <PaymentPicker
              coin
              label="ارز را انتخاب کنید"
              items={currencies}
              value={asset}
              disabled={busy}
              onChange={(next) => {
                if (next !== asset) setPickedNetwork('');
                setAsset(next);
                setMessage('');
              }}
            />
          )}

          {asset && source && (
            <LiveRate key={page.id + source + asset} id={page.id} asset={asset} source={source} />
          )}
          {networks.length > 1 && (
            <fieldset className="space-y-2">
              <legend className="text-sm font-bold">شبکه واریز</legend>
              <div className="grid auto-cols-fr grid-flow-col gap-2">
                {networks.map((n) => (
                  <label
                    key={n}
                    className={
                      'relative flex cursor-pointer flex-col items-center gap-1 rounded-xl border px-1 py-3 text-center focus-within:ring-2 focus-within:ring-primary ' +
                      (network === n
                        ? 'border-primary bg-primary/10 text-primary'
                        : 'hover:border-primary/60')
                    }
                  >
                    <span className="flex flex-col items-center gap-1">
                      <span
                        className="size-6 rounded-full bg-cover"
                        style={{
                          backgroundImage:
                            'url(' + (coinIcons[networkInfo[n]?.icon ?? n] ?? '') + ')',
                        }}
                      />
                      <span>
                        <bdi dir="ltr" className="block font-bold">
                          {n}
                        </bdi>
                        <span className="block text-xs text-muted-foreground">
                          {networkInfo[n]?.label}
                        </span>
                      </span>
                    </span>
                    <input
                      type="radio"
                      name="network"
                      value={n}
                      checked={network === n}
                      onChange={() => {
                        setPickedNetwork(n);
                        setMessage('');
                      }}
                      disabled={busy}
                      className="absolute start-2 top-2 size-3.5 accent-emerald-600"
                    />
                  </label>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">
                شبکه را مطابق شبکهٔ برداشت صرافی انتخاب کنید.
              </p>
            </fieldset>
          )}
          {network === 'BEP20' && (
            <p className="text-xs leading-5 text-muted-foreground">
              برای برداشت تتر در صرافی، شبکهٔ <bdi>BNB Smart Chain (BEP20)</bdi> را انتخاب کنید.
            </p>
          )}
          <p>
            مبلغ دقیق با کارمزد و کد یکتا در مرحله بعد نمایش داده می‌شود. مبدأ واریز جداگانه بررسی
            خواهد شد.
          </p>
        </>
      ) : (
        <>
          <p>
            {source === 'iran' ? 'صرافی ایرانی' : 'صرافی غیرایرانی'} · فقط شبکه{' '}
            <bdi>{quote.network === 'BEP20' ? 'BNB Smart Chain (BEP20)' : quote.network}</bdi>
          </p>
          {quote.master && (
            <p className="break-all">
              قرارداد توکن <bdi>{quote.master}</bdi>
            </p>
          )}
          <p>
            {quote.provider === 'nobitex' ? 'نرخ ثبت‌شدهٔ نوبیتکس' : 'نرخ هر واحد'}{' '}
            {Number(quote.rate_rial).toLocaleString('fa-IR')} ریال · با کارمزد{' '}
            {Number(quote.gross_rial).toLocaleString('fa-IR')} ریال پیش از گرد کردن و کد یکتا
          </p>
          {expired ? (
            <p role="alert">
              مهلت تمام شد. واریز نکنید. اگر قبلاً پرداخت کرده‌اید شناسه را بررسی کنید.
            </p>
          ) : (
            <>
              <p>مبلغ دقیق دریافتی پس از کسر هزینه برداشت صرافی</p>
              <strong
                dir="ltr"
                className="block rounded-xl bg-primary/10 py-4 text-center text-2xl text-primary"
              >
                <span
                  aria-hidden="true"
                  className="me-2 inline-block size-7 rounded-full bg-cover align-middle"
                  style={{ backgroundImage: 'url(' + (coinIcons[quote.asset] ?? '') + ')' }}
                />
                {quote.amount} {quote.asset}
              </strong>
              <p>آدرس واریز</p>
              <code
                dir="ltr"
                className="block break-all rounded-lg border p-3 text-left select-all"
              >
                {quote.address}
              </code>
              <p>
                تراکنش باید تا {new Date(quote.expires_at).toLocaleString('fa-IR')} در بلاک ثبت شود.
                اگر صرافی مبلغ دقیق را نمی‌پذیرد، پرداخت نکنید.
              </p>
            </>
          )}
          <p>شناسه پیگیری را برای بررسی دوباره در این صفحه ذخیره کنید.</p>
          <code className="block break-all" dir="ltr">
            {quote.id}
          </code>
          <input
            aria-label="شناسه تراکنش"
            placeholder="TXID"
            className={field}
            dir="ltr"
            value={txid}
            onChange={(e) => setTxid(e.target.value.trim())}
          />
        </>
      )}
      <button
        type="button"
        className="w-full rounded-xl bg-primary p-3 font-bold text-primary-foreground disabled:opacity-50"
        disabled={
          busy ||
          (recover && !reference) ||
          (checking ? !/^(0x)?[a-f0-9]{64}$/i.test(txid) : !ready || !network)
        }
        onClick={submit}
      >
        {busy ? 'در حال بررسی…' : checking ? 'بررسی تراکنش و وضعیت' : 'دریافت نرخ و آدرس'}
      </button>
      <p role="status">{message}</p>
    </div>
  );
}
