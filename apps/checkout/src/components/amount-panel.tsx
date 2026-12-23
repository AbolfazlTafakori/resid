'use client';

import { type PublicPaymentLink } from '@resid/shared';
import { AlertTriangle, Check, Copy } from 'lucide-react';
import * as React from 'react';
import { type AmountBreakdown, buildAmountBreakdown, toWholeToman } from '@/lib/amount';
import { formatAmountNumber } from '@/lib/format';
import type { CheckoutLocale, CheckoutStrings } from '@/lib/i18n';

type AmountUnit = AmountBreakdown['unit'];

function AmountCopyButton({
  label,
  copiedLabel,
  copied,
  onCopy,
}: {
  label: string;
  copiedLabel: string;
  copied: boolean;
  onCopy: () => void;
}) {
  const Icon = copied ? Check : Copy;
  return (
    <button
      type="button"
      onClick={onCopy}
      aria-live="polite"
      className="inline-flex min-h-[34px] items-center gap-1.5 border border-border bg-card px-3 text-xs font-bold text-foreground shadow-sm transition hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      style={{ borderRadius: 'calc(var(--brand-radius, 1rem) * 0.6)' }}
    >
      <Icon
        className="h-3.5 w-3.5"
        style={{ color: 'var(--brand-accent, hsl(var(--primary)))' }}
        aria-hidden="true"
      />
      <span>{copied ? copiedLabel : label}</span>
    </button>
  );
}

function BreakdownRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-semibold text-foreground">{value}</dd>
    </div>
  );
}

export function AmountPanel({
  link,
  locale,
  strings,
}: {
  link: PublicPaymentLink;
  locale: CheckoutLocale;
  strings: CheckoutStrings;
}) {
  const [copiedUnit, setCopiedUnit] = React.useState<AmountUnit | null>(null);
  const resetTimer = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  React.useEffect(() => () => clearTimeout(resetTimer.current), []);

  const toman = toWholeToman(link.total_amount_rial);
  const breakdown = buildAmountBreakdown(
    link.base_amount_rial,
    link.code,
    link.total_amount_rial,
  );
  const format = (value: number, unit: AmountUnit) =>
    `${formatAmountNumber(value, locale)} ${unit === 'toman' ? strings.tomanUnit : strings.rialUnit}`;

  async function copyAmount(value: number, unit: AmountUnit) {
    clearTimeout(resetTimer.current);
    try {
      await navigator.clipboard.writeText(String(value));
      setCopiedUnit(unit);
      resetTimer.current = setTimeout(() => setCopiedUnit(null), 2000);
    } catch {
      setCopiedUnit(null);
    }
  }

  return (
    <div className="pb-3 tabular-nums">
      <p className="mb-3 flex items-start gap-2 rounded-xl border border-warning/40 bg-warning/10 px-3 py-2 text-xs font-semibold leading-relaxed text-foreground">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
        <span>{strings.exactAmountWarning}</span>
      </p>

      <span className="text-xs font-semibold text-muted-foreground">{strings.payableLabel}</span>
      <div className="mt-1 space-y-2">
        {toman !== null && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-2xl font-extrabold tracking-tight text-foreground sm:text-[26px]">
              {format(toman, 'toman')}
            </span>
            <AmountCopyButton
              label={strings.copyToman}
              copiedLabel={strings.copiedAmount}
              copied={copiedUnit === 'toman'}
              onCopy={() => void copyAmount(toman, 'toman')}
            />
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span
            className={
              toman === null
                ? 'text-2xl font-extrabold tracking-tight text-foreground sm:text-[26px]'
                : 'text-base font-bold text-foreground'
            }
          >
            {format(link.total_amount_rial, 'rial')}
          </span>
          <AmountCopyButton
            label={strings.copyRial}
            copiedLabel={strings.copiedAmount}
            copied={copiedUnit === 'rial'}
            onCopy={() => void copyAmount(link.total_amount_rial, 'rial')}
          />
        </div>
      </div>

      <dl className="mt-3 space-y-1.5 border-t border-border/70 pt-2.5 text-xs">
        <BreakdownRow
          label={strings.orderAmountLabel}
          value={format(breakdown.order, breakdown.unit)}
        />
        <BreakdownRow
          label={strings.uniqueCodeLabel}
          value={`+ ${format(breakdown.code, breakdown.unit)}`}
        />
        <BreakdownRow
          label={strings.payableLabel}
          value={`= ${format(breakdown.total, breakdown.unit)}`}
        />
      </dl>
      <p className="mt-1.5 text-[11px] leading-relaxed text-muted-foreground">
        {strings.codeIncludedHint}
      </p>
    </div>
  );
}
