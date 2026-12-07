import type { PublicPaymentLink } from '@resid/shared';
import { CheckCircle2, Clock, XCircle } from 'lucide-react';
import Link from 'next/link';
import { formatAmountNumber, formatTimestampDisplay } from '@/lib/format';
import type { CheckoutLocale, CheckoutStrings } from '@/lib/i18n';

export function PaidSuccessCard({
  link,
  locale,
  strings,
}: {
  link: PublicPaymentLink;
  locale: CheckoutLocale;
  strings: CheckoutStrings;
}) {
  const safeCallback =
    link.callback_url &&
    (link.callback_url.startsWith('http://') || link.callback_url.startsWith('https://'))
      ? link.callback_url
      : null;

  return (
    <div
      dir={locale === 'en' ? 'ltr' : 'rtl'}
      className="mx-auto w-full max-w-[420px] px-4 py-8"
    >
      <div className="relative overflow-hidden rounded-2xl border bg-card p-6 text-center shadow-sm">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-1.5 bg-primary"
        />
        <div className="animate-check-in mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-primary/15 text-primary">
          <CheckCircle2 className="h-10 w-10" aria-hidden="true" />
        </div>

        <h1 className="mt-4 text-xl font-bold text-foreground">{strings.paidTitle}</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">{strings.paidSubtitle}</p>

        <div className="mt-5 space-y-2.5 rounded-xl border bg-muted/40 p-4 text-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="text-muted-foreground">{strings.amountLabel}</span>
            <span className="font-bold tabular-nums text-foreground">
              {formatAmountNumber(link.total_toman, locale)} {strings.tomanUnit}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-muted-foreground">{strings.orderRefLabel}</span>
            <span dir="ltr" className="font-mono font-medium">
              {link.order_ref}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-muted-foreground">{strings.paidAtLabel}</span>
            <span className="tabular-nums">{formatTimestampDisplay(link.paid_at, locale)}</span>
          </div>
        </div>

        {safeCallback && (
          <a
            href={safeCallback}
            className="mt-5 flex min-h-[44px] w-full items-center justify-center rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {strings.backToMerchant}
          </a>
        )}
      </div>

      {!link.hide_powered_by && (
        <p className="mt-4 text-center text-xs text-muted-foreground">
          <Link href="/docs" className="hover:underline">
            {strings.poweredBy}
          </Link>
        </p>
      )}
    </div>
  );
}

export function ExpiredTerminalCard({
  link,
  locale,
  strings,
}: {
  link: PublicPaymentLink;
  locale: CheckoutLocale;
  strings: CheckoutStrings;
}) {
  const isCancelled = link.status === 'cancelled';
  const safeCallback =
    link.callback_url &&
    (link.callback_url.startsWith('http://') || link.callback_url.startsWith('https://'))
      ? link.callback_url
      : null;

  return (
    <div
      dir={locale === 'en' ? 'ltr' : 'rtl'}
      className="mx-auto w-full max-w-[420px] px-4 py-8"
    >
      <div className="rounded-2xl border bg-card p-6 text-center shadow-sm">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-destructive/15 text-destructive">
          {isCancelled ? (
            <XCircle className="h-8 w-8" aria-hidden="true" />
          ) : (
            <Clock className="h-8 w-8" aria-hidden="true" />
          )}
        </div>

        <h1 className="mt-4 text-lg font-bold text-foreground">
          {isCancelled ? strings.cancelledTitle : strings.expiredTitle}
        </h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          {isCancelled ? strings.cancelledSubtitle : strings.expiredSubtitle}
        </p>

        <div className="mt-4 rounded-xl bg-muted/50 px-4 py-2.5 text-xs">
          <span className="text-muted-foreground">{strings.orderRefLabel} </span>
          <span dir="ltr" className="font-mono font-medium">
            {link.order_ref}
          </span>
        </div>

        {safeCallback && (
          <a
            href={safeCallback}
            className="mt-5 flex min-h-[44px] w-full items-center justify-center rounded-xl border bg-background px-4 py-2.5 text-sm font-medium transition hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {strings.backToMerchant}
          </a>
        )}
      </div>

      {!link.hide_powered_by && (
        <p className="mt-4 text-center text-xs text-muted-foreground">
          <Link href="/docs" className="hover:underline">
            {strings.poweredBy}
          </Link>
        </p>
      )}
    </div>
  );
}
