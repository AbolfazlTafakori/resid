'use client';

import { useState } from 'react';
import type { PublicPaymentPage } from '@/lib/api';
import { parsePageRial } from '@/lib/format';

function groups(n: number): string {
  return Math.trunc(n).toLocaleString('en-US');
}

/**
 * Where a payer names what they owe. The fee is shown as its own line rather than folded into one
 * figure, because a total that silently exceeds what was typed is how a payment page loses trust.
 * The final figure is settled by the server, which adds a small unique amount so the transfer can be
 * told apart from every other one arriving on the same account — said plainly here rather than
 * sprung on the next screen.
 */
export function AmountEntry({ page }: { page: PublicPaymentPage }) {
  const [raw, setRaw] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const amount = parsePageRial(raw) ?? 0;

  // What the unique code may add, in Rial. Small orders get the narrow range, larger ones the wide
  // one — the same thresholds the server reserves by. Saying "a few Rial" would be a thousand Toman
  // short of the truth on the next screen, which is exactly where a payer stops trusting the page.
  const feeRate = Number(page.fee_percent) / 100;
  const estimatedFee =
    amount > 0 && feeRate > 0 ? Math.ceil((amount * feeRate) / (1 - feeRate)) : 0;
  const estimatedTotal = amount + estimatedFee;
  const codeCeiling = estimatedTotal >= 10_000_000 ? 99_990 : 9_990;

  const tooLittle = amount > 0 && amount < page.min_amount_rial;
  const tooMuch = page.max_amount_rial !== null && amount > 0 && amount > page.max_amount_rial;
  const ready = amount > 0 && !tooLittle && !tooMuch && !busy;

  async function submit() {
    if (!ready) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/pay-start/${encodeURIComponent(page.id)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount_rial: amount }),
      });
      if (res.status === 429) {
        setError('چند بار پشت سر هم تلاش شد. یک دقیقه صبر کنید و دوباره بزنید.');
        return;
      }
      if (!res.ok) {
        setError('در ساخت پرداخت مشکلی پیش آمد. دوباره تلاش کنید.');
        return;
      }
      const data = (await res.json()) as { id?: string };
      if (!data.id) {
        setError('در ساخت پرداخت مشکلی پیش آمد. دوباره تلاش کنید.');
        return;
      }
      window.location.href = `/p/${encodeURIComponent(data.id)}`;
    } catch {
      setError('ارتباط برقرار نشد. اینترنت خود را بررسی کنید.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <label className="block space-y-1.5">
        <span className="text-xs text-muted-foreground">مبلغی که می‌خواهید بپردازید (ریال)</span>
        <input
          dir="ltr"
          inputMode="numeric"
          autoComplete="off"
          value={raw}
          aria-invalid={raw !== '' && !amount}
          onBlur={() => {
            if (amount) setRaw(groups(amount));
          }}
          onFocus={() => {
            if (amount) setRaw(String(amount));
          }}
          onChange={(e) => setRaw(e.target.value)}
          placeholder="0"
          className="w-full border border-border bg-background px-4 py-3 text-left text-lg font-bold tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ring"
          style={{ borderRadius: 'var(--brand-radius, 0.85rem)' }}
        />
      </label>

      <p className="text-[11px] leading-relaxed text-muted-foreground">
        {page.max_amount_rial === null
          ? `کمترین مبلغ: ${groups(page.min_amount_rial)} ریال`
          : `بین ${groups(page.min_amount_rial)} تا ${groups(page.max_amount_rial)} ریال`}
      </p>

      {raw !== '' && !amount && (
        <p role="alert" className="text-xs font-semibold text-destructive">
          مبلغ را به ریال و با عدد صحیح مثبت وارد کنید.
        </p>
      )}
      {tooLittle && (
        <p className="text-xs font-semibold text-destructive">مبلغ کمتر از حداقل این صفحه است.</p>
      )}
      {tooMuch && (
        <p className="text-xs font-semibold text-destructive">مبلغ بیشتر از سقف این صفحه است.</p>
      )}

      {amount > 0 && !tooLittle && !tooMuch && (
        <div
          className="space-y-2 border border-border/75 bg-muted/35 p-4 text-xs sm:text-sm"
          style={{ borderRadius: 'var(--brand-radius, 0.85rem)' }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-muted-foreground">به فروشگاه می‌رسد</span>
            <span className="font-semibold tabular-nums">{groups(amount)}</span>
          </div>
          {estimatedFee > 0 && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground">کارمزد ({page.fee_percent}٪)</span>
              <span className="font-semibold tabular-nums">{groups(estimatedFee)}</span>
            </div>
          )}
          <div className="flex items-center justify-between gap-2 border-t border-dashed border-border pt-2">
            <span className="text-muted-foreground">حدود پرداخت شما</span>
            <span className="font-extrabold tabular-nums">{groups(estimatedTotal)} ریال</span>
          </div>
          <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
            <span>کد یکتا (در صفحه‌ی بعد)</span>
            <span className="tabular-nums">تا {groups(codeCeiling)}</span>
          </div>
          <p className="pt-1 text-[11px] leading-relaxed text-muted-foreground">
            مبلغ دقیق در صفحه‌ی بعد نوشته می‌شود و تا {groups(codeCeiling)} ریال از این عدد بیشتر
            خواهد بود. این مبلغ کوچک باعث می‌شود واریز شما از واریزهای دیگر همان حساب تشخیص داده شود
            و بدون فرستادن رسید، خودکار تأیید شود.
          </p>
        </div>
      )}

      {error && <p className="text-xs font-semibold text-destructive">{error}</p>}

      <button
        type="button"
        onClick={submit}
        disabled={!ready}
        className="flex min-h-[46px] w-full items-center justify-center px-4 py-2.5 text-sm font-bold shadow-sm transition hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-50"
        style={{
          backgroundColor: 'var(--brand-accent, hsl(var(--primary)))',
          color: 'var(--brand-accent-fg, hsl(var(--primary-foreground)))',
          borderRadius: 'var(--brand-radius, 0.85rem)',
        }}
      >
        {busy ? 'در حال ساخت پرداخت...' : 'ادامه'}
      </button>
    </div>
  );
}
