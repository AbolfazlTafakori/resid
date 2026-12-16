'use client';

import { QrCode, X } from 'lucide-react';
import * as React from 'react';
import type { CheckoutLocale, CheckoutStrings } from '@/lib/i18n';
import { formatAmountNumber, formatCardGroups, toLatinClipboardDigits } from '@/lib/format';

export function QrModal({
  open,
  onClose,
  cardNumber,
  totalRial,
  orderRef,
  locale,
  strings,
}: {
  open: boolean;
  onClose: () => void;
  cardNumber: string;
  totalRial: number;
  orderRef: string;
  locale: CheckoutLocale;
  strings: CheckoutStrings;
}) {
  const [dataUrl, setDataUrl] = React.useState<string>('');

  React.useEffect(() => {
    if (!open) return;
    const latinCard = toLatinClipboardDigits(cardNumber) || cardNumber;
    const payload = `RESID:C2C|CARD:${latinCard}|AMOUNT_RIAL:${totalRial}|REF:${orderRef}`;
    let active = true;
    void import('qrcode').then((mod) =>
      mod.default
        .toDataURL(payload, {
          width: 240,
          margin: 2,
          color: { dark: '#0f172a', light: '#ffffff' },
        })
        .then((url) => {
          if (active) setDataUrl(url);
        }),
    );
    return () => {
      active = false;
    };
  }, [open, cardNumber, totalRial, orderRef]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-sm overflow-hidden rounded-3xl border border-border/80 bg-card p-6 text-card-foreground shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-primary/80 via-primary to-primary/60"
        />
        <div className="mb-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/12 text-primary">
              <QrCode className="h-5 w-5" aria-hidden="true" />
            </div>
            <h2 id="qr-dialog-title" className="text-base font-bold tracking-tight">
              {strings.qrModalTitle}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={strings.close}
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-muted-foreground transition hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mx-auto flex h-[248px] w-[248px] items-center justify-center rounded-2xl border border-slate-200/90 bg-white p-3 shadow-inner">
          {dataUrl ? (
            <img
              src={dataUrl}
              alt={strings.qrModalTitle}
              width={224}
              height={224}
              className="rounded-lg"
            />
          ) : (
            <span className="text-xs font-medium text-slate-500">...</span>
          )}
        </div>

        <p className="mt-3.5 text-center text-xs leading-relaxed text-muted-foreground">
          {strings.qrModalHint}
        </p>
        <div className="mt-4 divide-y divide-border/60 rounded-2xl border border-border/70 bg-muted/40 px-3.5 text-xs tabular-nums">
          <div className="flex items-center justify-between gap-3 py-2.5">
            <span className="text-muted-foreground">{strings.destCardLabel}</span>
            <span dir="ltr" className="font-mono font-bold tracking-wider text-foreground">
              {formatCardGroups(cardNumber, locale)}
            </span>
          </div>
          <div className="flex items-center justify-between gap-3 py-2.5">
            <span className="text-muted-foreground">{strings.amountLabel}</span>
            <span className="font-bold text-foreground">
              {formatAmountNumber(totalRial, locale)} {strings.rialUnit}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
