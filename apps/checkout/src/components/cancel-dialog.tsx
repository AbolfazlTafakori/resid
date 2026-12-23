'use client';

import { Loader2 } from 'lucide-react';
import * as React from 'react';
import type { CheckoutStrings } from '@/lib/i18n';

/** Asks first: cancelling after the money was sent would leave the payment unconfirmed. */
export function CancelDialog({
  strings,
  onCancelPayment,
  onClose,
}: {
  strings: CheckoutStrings;
  onCancelPayment: () => Promise<boolean>;
  onClose: () => void;
}) {
  const dialogRef = React.useRef<HTMLDialogElement>(null);
  const [state, setState] = React.useState<'idle' | 'busy' | 'failed'>('idle');

  React.useEffect(() => {
    dialogRef.current?.showModal();
  }, []);

  async function confirm() {
    setState('busy');
    // On success the page itself moves on to the cancelled view or back to the shop.
    if (!(await onCancelPayment())) setState('failed');
  }

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      aria-labelledby="cancel-title"
      className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl border border-border bg-card p-5 text-card-foreground shadow-2xl backdrop:bg-slate-950/65"
    >
      <h2 id="cancel-title" className="text-base font-bold">
        {strings.cancelDialogTitle}
      </h2>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
        {strings.cancelDialogBody}
      </p>
      {state === 'failed' && (
        <p role="alert" className="mt-2 text-xs font-semibold text-destructive">
          {strings.cancelFailed}
        </p>
      )}
      <div className="mt-5 grid grid-cols-2 gap-2">
        <button
          type="button"
          autoFocus
          onClick={() => dialogRef.current?.close()}
          className="min-h-[44px] rounded-xl bg-primary px-3 text-sm font-bold text-primary-foreground transition hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {strings.continuePayment}
        </button>
        <button
          type="button"
          disabled={state === 'busy'}
          onClick={() => void confirm()}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-destructive/50 px-3 text-sm font-bold text-destructive transition hover:bg-destructive/10 disabled:opacity-70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {state === 'busy' && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          {strings.cancelPayment}
        </button>
      </div>
    </dialog>
  );
}
