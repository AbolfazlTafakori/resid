'use client';

import { type PublicPaymentLink } from '@resid/shared';
import { AlertTriangle, ArrowLeftRight, Check, Copy } from 'lucide-react';
import * as React from 'react';
import { formatRial } from '@/lib/format';
import type { CheckoutStrings } from '@/lib/i18n';

function BreakdownRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-semibold text-foreground">{value}</dd>
    </div>
  );
}

/** Colours the digits that belong to this order alone, so rounding them off feels wrong. */
function HighlightedAmount({ link, strings }: { link: PublicPaymentLink; strings: CheckoutStrings }) {
  const text = formatRial(link.total_amount_rial, strings);
  const end = text.lastIndexOf(' ');
  let start = end;
  for (let digits = String(link.code).length; digits > 0 && start > 0; start -= 1) {
    if (text[start - 1] !== ',') digits -= 1;
  }
  return (
    <span className="text-2xl font-extrabold tracking-tight text-foreground sm:text-[26px]">
      {text.slice(0, start)}
      <span className="text-warning">{text.slice(start, end)}</span>
      {text.slice(end)}
    </span>
  );
}

function ExactAmountNotice({ strings }: { strings: CheckoutStrings }) {
  return (
    <div
      role="note"
      className="mt-3 rounded-xl border border-warning/40 bg-warning/10 px-3.5 py-3 text-xs leading-relaxed text-foreground"
    >
      <p className="text-[13px] font-bold">{strings.exactAmountTitle}</p>
      <p className="mt-1">{strings.exactAmountReason}</p>
      <ul className="mt-2 space-y-1.5 border-t border-warning/25 pt-2">
        <li className="flex items-start gap-2">
          <ArrowLeftRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" aria-hidden="true" />
          <span>{strings.unitTip}</span>
        </li>
        <li className="flex items-start gap-2">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" aria-hidden="true" />
          <span>{strings.wrongAmountWarning}</span>
        </li>
      </ul>
    </div>
  );
}

/** Amounts are shown only in Rial: two units side by side made people transfer the wrong one. */
export function AmountPanel({
  link,
  strings,
}: {
  link: PublicPaymentLink;
  strings: CheckoutStrings;
}) {
  const [copied, setCopied] = React.useState(false);
  const resetTimer = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  React.useEffect(() => () => clearTimeout(resetTimer.current), []);

  async function copyAmount() {
    clearTimeout(resetTimer.current);
    try {
      await navigator.clipboard.writeText(String(link.total_amount_rial));
      setCopied(true);
      resetTimer.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  const CopyIcon = copied ? Check : Copy;
  return (
    <div className="pb-3 tabular-nums">
      <span className="text-xs font-semibold text-muted-foreground">{strings.payableLabel}</span>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
        <HighlightedAmount link={link} strings={strings} />
        <button
          type="button"
          onClick={() => void copyAmount()}
          aria-live="polite"
          className="inline-flex min-h-[34px] items-center gap-1.5 border border-border bg-card px-3 text-xs font-bold text-foreground shadow-sm transition hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          style={{ borderRadius: 'calc(var(--brand-radius, 1rem) * 0.6)' }}
        >
          <CopyIcon
            className="h-3.5 w-3.5"
            style={{ color: 'var(--brand-accent, hsl(var(--primary)))' }}
            aria-hidden="true"
          />
          <span>{copied ? strings.copiedAmount : strings.copyAmount}</span>
        </button>
      </div>

      <ExactAmountNotice strings={strings} />

      <dl className="mt-3 space-y-1.5 border-t border-border/70 pt-2.5 text-xs">
        <BreakdownRow
          label={strings.orderAmountLabel}
          value={formatRial(link.base_amount_rial, strings)}
        />
        <BreakdownRow
          label={strings.uniqueCodeLabel}
          value={`+ ${formatRial(link.code, strings)}`}
        />
      </dl>
    </div>
  );
}
