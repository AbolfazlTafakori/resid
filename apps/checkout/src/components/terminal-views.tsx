import type { PublicPaymentLink } from '@resid/shared';
import { CheckCircle2, Clock, Hourglass, XCircle } from 'lucide-react';
import Link from 'next/link';
import { sanitizeSupportUrl } from '@/lib/brand-theme';
import { formatAmountNumber, formatTimestampDisplay } from '@/lib/format';
import type { CheckoutLocale, CheckoutStrings } from '@/lib/i18n';

function resolveSafeCallback(link: PublicPaymentLink): string | null {
  const candidate = link.signed_callback_url ?? link.callback_url;
  if (!candidate) return null;
  if (candidate.startsWith('http://') || candidate.startsWith('https://')) {
    return candidate;
  }
  return null;
}

function ConditionalPoweredBy({
  link,
  strings,
}: {
  link: PublicPaymentLink;
  strings: CheckoutStrings;
}) {
  if (!link.brand.show_powered_by || link.hide_powered_by) {
    return null;
  }
  return (
    <p className="mt-4 text-center text-xs text-muted-foreground">
      <Link href="/docs" className="hover:underline">
        {strings.poweredBy}
      </Link>
    </p>
  );
}

export function PaidSuccessCard({
  link,
  locale,
  strings,
  previewMode = false,
}: {
  link: PublicPaymentLink;
  locale: CheckoutLocale;
  strings: CheckoutStrings;
  previewMode?: boolean;
}) {
  const safeCallback = resolveSafeCallback(link);
  const customSuccess = link.brand.success_text?.trim() || strings.paidSubtitle;
  const ctaLabel = link.callback_button_text?.trim() || strings.backToMerchant;

  return (
    <div
      dir={locale === 'en' ? 'ltr' : 'rtl'}
      className="mx-auto w-full max-w-[420px] px-4 py-8"
    >
      <div
        className="relative overflow-hidden border bg-card p-6 text-center shadow-sm"
        style={{ borderRadius: 'var(--brand-radius, 1rem)' }}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-1.5"
          style={{ backgroundColor: 'var(--brand-accent, hsl(var(--primary)))' }}
        />
        <div
          className="animate-check-in mx-auto flex h-16 w-16 items-center justify-center rounded-full"
          style={{
            backgroundColor: 'color-mix(in srgb, var(--brand-accent, #047857) 14%, transparent)',
            color: 'var(--brand-accent, #047857)',
          }}
        >
          <CheckCircle2 className="h-10 w-10" aria-hidden="true" />
        </div>

        <h1 className="mt-4 text-xl font-bold text-foreground">{strings.paidTitle}</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">{customSuccess}</p>

        <div
          className="mt-5 space-y-2.5 border bg-muted/40 p-4 text-sm"
          style={{ borderRadius: 'var(--brand-radius, 0.75rem)' }}
        >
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

        {safeCallback && !previewMode && (
          <a
            href={safeCallback}
            className="mt-5 flex min-h-[44px] w-full items-center justify-center px-4 py-2.5 text-sm font-semibold transition hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            style={{
              backgroundColor: 'var(--brand-accent, hsl(var(--primary)))',
              color: 'var(--brand-accent-fg, hsl(var(--primary-foreground)))',
              borderRadius: 'var(--brand-radius, 0.75rem)',
            }}
          >
            {ctaLabel}
          </a>
        )}
      </div>

      <ConditionalPoweredBy link={link} strings={strings} />
    </div>
  );
}

export function PaidReviewCard({
  link,
  locale,
  strings,
}: {
  link: PublicPaymentLink;
  locale: CheckoutLocale;
  strings: CheckoutStrings;
}) {
  const safeSupportUrl = sanitizeSupportUrl(link.brand.support_url);
  return (
    <div
      dir={locale === 'en' ? 'ltr' : 'rtl'}
      className="mx-auto w-full max-w-[420px] px-4 py-8"
    >
      <div
        className="border bg-card p-6 text-center shadow-sm"
        style={{ borderRadius: 'var(--brand-radius, 1rem)' }}
      >
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-warning/15 text-warning">
          <Hourglass className="h-7 w-7" aria-hidden="true" />
        </div>

        <h1 className="mt-4 text-lg font-bold text-foreground">{strings.paidReviewTitle}</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">{strings.paidReviewSubtitle}</p>

        <div
          className="mt-5 space-y-2 border bg-muted/40 p-4 text-xs"
          style={{ borderRadius: 'var(--brand-radius, 0.75rem)' }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-muted-foreground">{strings.amountLabel}</span>
            <span className="font-bold tabular-nums text-foreground">
              {formatAmountNumber(link.total_toman, locale)} {strings.tomanUnit}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-muted-foreground">{strings.orderRefLabel}</span>
            <span dir="ltr" className="font-mono font-medium">
              {link.order_ref}
            </span>
          </div>
        </div>

        {safeSupportUrl && (
          <a
            href={safeSupportUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-4 flex min-h-[44px] w-full items-center justify-center border bg-background px-4 py-2 text-xs font-medium text-foreground transition hover:bg-muted"
            style={{ borderRadius: 'var(--brand-radius, 0.75rem)' }}
          >
            {strings.supportWebsite}
          </a>
        )}
      </div>

      <ConditionalPoweredBy link={link} strings={strings} />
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
      <div
        className="border bg-card p-6 text-center shadow-sm"
        style={{ borderRadius: 'var(--brand-radius, 1rem)' }}
      >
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

        <div
          className="mt-4 bg-muted/50 px-4 py-2.5 text-xs"
          style={{ borderRadius: 'var(--brand-radius, 0.75rem)' }}
        >
          <span className="text-muted-foreground">{strings.orderRefLabel} </span>
          <span dir="ltr" className="font-mono font-medium">
            {link.order_ref}
          </span>
        </div>

        {safeCallback && (
          <a
            href={safeCallback}
            className="mt-5 flex min-h-[44px] w-full items-center justify-center border bg-background px-4 py-2.5 text-sm font-medium transition hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            style={{ borderRadius: 'var(--brand-radius, 0.75rem)' }}
          >
            {link.callback_button_text?.trim() || strings.backToMerchant}
          </a>
        )}
      </div>

      <ConditionalPoweredBy link={link} strings={strings} />
    </div>
  );
}
