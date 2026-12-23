import type { PublicPaymentLink } from '@resid/shared';
import { CheckCircle2, Clock, Hourglass, Loader2, RotateCcw, XCircle } from 'lucide-react';
import Link from 'next/link';
import type * as React from 'react';
import { SupportLinks } from '@/components/support-links';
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
      className="mx-auto flex min-h-screen w-full max-w-[436px] flex-col justify-center px-4 py-8"
    >
      <div
        className="relative overflow-hidden border border-border/80 bg-card p-6 text-center shadow-[0_8px_30px_rgba(15,23,42,0.06)] dark:shadow-[0_12px_36px_rgba(0,0,0,0.45)]"
        style={{ borderRadius: 'var(--brand-radius, 1.25rem)' }}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-1.5"
          style={{ backgroundColor: 'var(--brand-accent, hsl(var(--primary)))' }}
        />
        <div
          className="animate-check-in mx-auto mt-1 flex h-16 w-16 items-center justify-center rounded-full ring-8"
          style={{
            backgroundColor: 'color-mix(in srgb, var(--brand-accent, #047857) 16%, transparent)',
            color: 'var(--brand-accent, #047857)',
            '--tw-ring-color': 'color-mix(in srgb, var(--brand-accent, #047857) 8%, transparent)',
          } as React.CSSProperties}
        >
          <CheckCircle2 className="h-9 w-9" aria-hidden="true" />
        </div>

        <h1 className="mt-5 text-xl font-extrabold tracking-tight text-foreground">
          {strings.paidTitle}
        </h1>
        <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground sm:text-sm">
          {customSuccess}
        </p>

        {/* Dashed Receipt Divider */}
        <div className="my-5 border-t border-dashed border-border" />

        <div
          className="space-y-2.5 border border-border/75 bg-muted/35 p-4 text-xs sm:text-sm"
          style={{ borderRadius: 'var(--brand-radius, 0.85rem)' }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-muted-foreground">{strings.amountLabel}</span>
            <span className="font-extrabold tabular-nums text-foreground">
              {link.total_amount_rial % 10 === 0
                ? `${formatAmountNumber(link.total_toman, locale)} ${strings.tomanUnit}`
                : `${formatAmountNumber(link.total_amount_rial, locale)} ${strings.rialUnit}`}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-muted-foreground">{strings.orderRefLabel}</span>
            <span dir="ltr" className="font-mono font-semibold text-foreground">
              {link.order_ref}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-muted-foreground">{strings.paidAtLabel}</span>
            <span className="tabular-nums text-foreground">
              {formatTimestampDisplay(link.paid_at, locale)}
            </span>
          </div>
        </div>

        {safeCallback && !previewMode && (
          <a
            href={safeCallback}
            className="mt-5 flex min-h-[46px] w-full items-center justify-center px-4 py-2.5 text-sm font-bold shadow-sm transition hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            style={{
              backgroundColor: 'var(--brand-accent, hsl(var(--primary)))',
              color: 'var(--brand-accent-fg, hsl(var(--primary-foreground)))',
              borderRadius: 'var(--brand-radius, 0.85rem)',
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
      className="mx-auto flex min-h-screen w-full max-w-[436px] flex-col justify-center px-4 py-8"
    >
      <div
        className="border border-border/80 bg-card p-6 text-center shadow-[0_8px_30px_rgba(15,23,42,0.06)] dark:shadow-[0_12px_36px_rgba(0,0,0,0.45)]"
        style={{ borderRadius: 'var(--brand-radius, 1.25rem)' }}
      >
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-warning/15 text-warning ring-8 ring-warning/10">
          <Hourglass className="h-7 w-7" aria-hidden="true" />
        </div>

        <h1 className="mt-5 text-lg font-extrabold tracking-tight text-foreground">
          {strings.paidReviewTitle}
        </h1>
        <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground sm:text-sm">
          {strings.paidReviewSubtitle}
        </p>

        <div className="my-5 border-t border-dashed border-border" />

        <div
          className="space-y-2.5 border border-border/75 bg-muted/35 p-4 text-xs"
          style={{ borderRadius: 'var(--brand-radius, 0.85rem)' }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-muted-foreground">{strings.amountLabel}</span>
            <span className="font-bold tabular-nums text-foreground">
              {link.total_amount_rial % 10 === 0
                ? `${formatAmountNumber(link.total_toman, locale)} ${strings.tomanUnit}`
                : `${formatAmountNumber(link.total_amount_rial, locale)} ${strings.rialUnit}`}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-muted-foreground">{strings.orderRefLabel}</span>
            <span dir="ltr" className="font-mono font-semibold text-foreground">
              {link.order_ref}
            </span>
          </div>
        </div>

        {safeSupportUrl && (
          <a
            href={safeSupportUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-5 flex min-h-[44px] w-full items-center justify-center border border-border/80 bg-background px-4 py-2 text-xs font-semibold text-foreground transition hover:bg-muted"
            style={{ borderRadius: 'var(--brand-radius, 0.85rem)' }}
          >
            {strings.supportWebsite}
          </a>
        )}
      </div>

      <ConditionalPoweredBy link={link} strings={strings} />
    </div>
  );
}

type NoticeTone = 'destructive' | 'warning';

const NOTICE_TONE_CLASSES: Record<NoticeTone, string> = {
  destructive: 'bg-destructive/15 text-destructive ring-destructive/10',
  warning: 'bg-warning/15 text-warning ring-warning/10',
};

function NoticeCard({
  link,
  locale,
  strings,
  tone,
  icon,
  title,
  subtitle,
  children,
}: {
  link: PublicPaymentLink;
  locale: CheckoutLocale;
  strings: CheckoutStrings;
  tone: NoticeTone;
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  children?: React.ReactNode;
}) {
  return (
    <div
      dir={locale === 'en' ? 'ltr' : 'rtl'}
      className="mx-auto flex min-h-screen w-full max-w-[436px] flex-col justify-center px-4 py-8"
    >
      <div
        role="status"
        className="border border-border/80 bg-card p-6 text-center shadow-[0_8px_30px_rgba(15,23,42,0.06)] dark:shadow-[0_12px_36px_rgba(0,0,0,0.45)]"
        style={{ borderRadius: 'var(--brand-radius, 1.25rem)' }}
      >
        <div
          className={`mx-auto flex h-16 w-16 items-center justify-center rounded-full ring-8 ${NOTICE_TONE_CLASSES[tone]}`}
        >
          {icon}
        </div>

        <h1 className="mt-5 text-lg font-extrabold tracking-tight text-foreground">{title}</h1>
        <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground sm:text-sm">{subtitle}</p>

        <div
          className="mt-5 border border-border/75 bg-muted/40 px-4 py-3 text-xs"
          style={{ borderRadius: 'var(--brand-radius, 0.85rem)' }}
        >
          <span className="text-muted-foreground">{strings.orderRefLabel} </span>
          <span dir="ltr" className="font-mono font-semibold text-foreground">
            {link.order_ref}
          </span>
        </div>

        {children}
      </div>

      <ConditionalPoweredBy link={link} strings={strings} />
    </div>
  );
}

function AlreadyPaidNotice({ text }: { text: string }) {
  return (
    <p className="mt-3 rounded-xl border border-warning/40 bg-warning/10 px-3 py-2.5 text-xs font-semibold leading-relaxed text-foreground">
      {text}
    </p>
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
    <NoticeCard
      link={link}
      locale={locale}
      strings={strings}
      tone="destructive"
      icon={
        isCancelled ? (
          <XCircle className="h-8 w-8" aria-hidden="true" />
        ) : (
          <Clock className="h-8 w-8" aria-hidden="true" />
        )
      }
      title={isCancelled ? strings.cancelledTitle : strings.expiredTitle}
      subtitle={isCancelled ? strings.cancelledSubtitle : strings.expiredSubtitle}
    >
      <AlreadyPaidNotice
        text={isCancelled ? strings.cancelledPaidNotice : strings.expiredPaidNotice}
      />
      <SupportLinks link={link} strings={strings} />
      {safeCallback && (
        <a
          href={safeCallback}
          className="mt-5 flex min-h-[46px] w-full items-center justify-center border border-border/80 bg-background px-4 py-2.5 text-sm font-semibold transition hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          style={{ borderRadius: 'var(--brand-radius, 0.85rem)' }}
        >
          {link.callback_button_text?.trim() || strings.backToMerchant}
        </a>
      )}
    </NoticeCard>
  );
}

export function FinalCheckCard({
  link,
  locale,
  strings,
}: {
  link: PublicPaymentLink;
  locale: CheckoutLocale;
  strings: CheckoutStrings;
}) {
  return (
    <NoticeCard
      link={link}
      locale={locale}
      strings={strings}
      tone="warning"
      icon={<Loader2 className="h-8 w-8 animate-spin" aria-hidden="true" />}
      title={strings.finalCheckTitle}
      subtitle={strings.finalCheckSubtitle}
    />
  );
}

export function ReversedCard({
  link,
  locale,
  strings,
}: {
  link: PublicPaymentLink;
  locale: CheckoutLocale;
  strings: CheckoutStrings;
}) {
  return (
    <NoticeCard
      link={link}
      locale={locale}
      strings={strings}
      tone="destructive"
      icon={<RotateCcw className="h-8 w-8" aria-hidden="true" />}
      title={strings.reversedTitle}
      subtitle={strings.reversedSubtitle}
    >
      <SupportLinks link={link} strings={strings} />
    </NoticeCard>
  );
}
