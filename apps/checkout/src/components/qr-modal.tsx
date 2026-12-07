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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-2xl border bg-card p-5 text-card-foreground shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <QrCode className="h-5 w-5 text-primary" aria-hidden="true" />
            <h2 id="qr-dialog-title" className="text-base font-bold">
              {strings.qrModalTitle}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={strings.close}
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mx-auto flex h-[240px] w-[240px] items-center justify-center rounded-xl border bg-white p-2">
          {dataUrl ? (
            <img src={dataUrl} alt={strings.qrModalTitle} width={224} height={224} />
          ) : (
            <span className="text-xs text-slate-500">...</span>
          )}
        </div>

        <p className="mt-3 text-center text-xs text-muted-foreground">{strings.qrModalHint}</p>
        <div className="mt-3 space-y-1 rounded-xl bg-muted/60 p-3 text-xs tabular-nums">
          <div className="flex justify-between gap-2">
            <span className="text-muted-foreground">{strings.destCardLabel}:</span>
            <span dir="ltr" className="font-mono font-semibold">
              {formatCardGroups(cardNumber, locale)}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-muted-foreground">{strings.amountLabel}</span>
            <span className="font-semibold">
              {formatAmountNumber(totalRial, locale)} {strings.rialUnit}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
