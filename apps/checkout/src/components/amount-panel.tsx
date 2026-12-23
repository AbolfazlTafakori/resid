'use client';

import { type PublicPaymentLink } from '@resid/shared';
import { AlertTriangle, Check, Copy } from 'lucide-react';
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

function ExactAmountWarning({ strings }: { strings: CheckoutStrings }) {
  return (
    <div
      role="note"
      className="mb-3 flex items-start gap-2 rounded-xl border border-warning/50 bg-warning/10 px-3 py-2.5 text-xs leading-relaxed text-foreground"
    >
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
      <div className="space-y-1">
        <p className="text-[13px] font-bold">{strings.exactAmountTitle}</p>
        <p className="text-muted-foreground">{strings.exactAmountBody}</p>
        <p className="font-semibold">{strings.wrongAmountWarning}</p>
      </div>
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
      <ExactAmountWarning strings={strings} />

      <span className="text-xs font-semibold text-muted-foreground">{strings.payableLabel}</span>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
        <span className="text-2xl font-extrabold tracking-tight text-foreground sm:text-[26px]">
          {formatRial(link.total_amount_rial, strings)}
        </span>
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

      <dl className="mt-3 space-y-1.5 border-t border-border/70 pt-2.5 text-xs">
        <BreakdownRow
          label={strings.orderAmountLabel}
          value={formatRial(link.base_amount_rial, strings)}
        />
        <BreakdownRow
          label={strings.uniqueCodeLabel}
          value={`+ ${formatRial(link.code, strings)}`}
        />
        <BreakdownRow
          label={strings.payableLabel}
          value={`= ${formatRial(link.total_amount_rial, strings)}`}
        />
      </dl>
      <p className="mt-1.5 text-[11px] leading-relaxed text-muted-foreground">
        {strings.codeIncludedHint}
      </p>
    </div>
  );
}
