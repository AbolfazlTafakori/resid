'use client';

import { type PublicBrand, type PublicPaymentLink } from '@resid/shared';
import {
  Check,
  ChevronDown,
  Clock,
  Copy,
  Landmark,
  Loader2,
  QrCode,
  ShieldCheck,
  Store,
  Undo2,
} from 'lucide-react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import * as React from 'react';
import { AmountPanel } from '@/components/amount-panel';
import { BankCard } from '@/components/bank-card';
import { CancelDialog } from '@/components/cancel-dialog';
import { SupportLinks } from '@/components/support-links';
import {
  ExpiredTerminalCard,
  FinalCheckCard,
  PaidReviewCard,
  PaidSuccessCard,
  resolveSafeCallback,
  ReversedCard,
} from '@/components/terminal-views';
import { buildBrandCssVariables, normalizeBrand } from '@/lib/brand-theme';
import { formatCountdownMmSs, toLatinClipboardDigits } from '@/lib/format';
import { type CheckoutLocale, type CheckoutStrings, getCheckoutStrings } from '@/lib/i18n';
import { usePaymentStatus } from '@/lib/use-payment-status';

const BankLauncherSheet = dynamic(
  () => import('@/components/bank-launcher-sheet').then((m) => m.BankLauncherSheet),
  { ssr: false },
);
const QrModal = dynamic(() => import('@/components/qr-modal').then((m) => m.QrModal), {
  ssr: false,
});

function MerchantLogoMark({
  logoUrl,
  merchantName,
  size = 'md',
}: {
  logoUrl: string | null;
  merchantName: string;
  size?: 'sm' | 'md' | 'lg';
}) {
  const [imgFailed, setImgFailed] = React.useState(false);

  React.useEffect(() => {
    setImgFailed(false);
  }, [logoUrl]);

  const dimClass =
    size === 'lg' ? 'h-14 w-14' : size === 'sm' ? 'h-9 w-9' : 'h-11 w-11';
  const iconClass =
    size === 'lg' ? 'h-6 w-6' : size === 'sm' ? 'h-4 w-4' : 'h-5 w-5';

  if (logoUrl && !imgFailed) {
    return (
      <div
        className={`relative flex shrink-0 items-center justify-center overflow-hidden border border-border/80 bg-white p-1.5 shadow-sm ${dimClass}`}
        style={{ borderRadius: 'var(--brand-radius, 0.9rem)' }}
      >
        <img
          src={logoUrl}
          alt={merchantName}
          onError={() => setImgFailed(true)}
          className="h-full w-full object-contain"
        />
      </div>
    );
  }

  return (
    <div
      className={`relative flex shrink-0 items-center justify-center border shadow-sm ${dimClass}`}
      style={{
        background:
          'linear-gradient(135deg, color-mix(in srgb, var(--brand-accent, #059669) 18%, #ffffff) 0%, color-mix(in srgb, var(--brand-accent, #059669) 8%, #f8fafc) 100%)',
        borderColor: 'color-mix(in srgb, var(--brand-accent, #059669) 30%, transparent)',
        color: 'var(--brand-accent, #059669)',
        borderRadius: 'var(--brand-radius, 0.9rem)',
      }}
    >
      <Store className={iconClass} aria-hidden="true" />
      <span
        aria-hidden="true"
        className="absolute -bottom-1 -end-1 flex h-4 w-4 items-center justify-center rounded-full border border-background bg-emerald-500 text-white shadow-sm"
      >
        <Check className="h-2.5 w-2.5 stroke-[3]" />
      </span>
    </div>
  );
}

function MerchantIdentityHeader({
  link,
  brand,
  altLocaleHref,
  langSwitchLabel,
  trustBadge,
  previewMode,
}: {
  link: PublicPaymentLink;
  brand: PublicBrand;
  altLocaleHref: string;
  langSwitchLabel: string;
  trustBadge: string;
  previewMode: boolean;
}) {
  if (brand.logo_position === 'center') {
    return (
      <header className="relative mb-4 flex flex-col items-center gap-2 text-center">
        <Link
          href={previewMode ? '#' : altLocaleHref}
          aria-disabled={previewMode}
          className="absolute end-0 top-0 inline-flex min-h-[36px] min-w-[40px] items-center justify-center rounded-xl border border-border/80 bg-card px-2.5 text-xs font-semibold text-muted-foreground shadow-sm transition hover:bg-muted"
        >
          {langSwitchLabel}
        </Link>
        <MerchantLogoMark logoUrl={brand.logo_url} merchantName={link.merchant_name} size="lg" />
        <div>
          <h1 className="text-base font-extrabold tracking-tight text-foreground">
            {link.merchant_name}
          </h1>
          <p className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-muted-foreground">
            <ShieldCheck
              className="h-3.5 w-3.5 shrink-0"
              style={{ color: 'var(--brand-accent, hsl(var(--primary)))' }}
              aria-hidden="true"
            />
            <span>{trustBadge}</span>
          </p>
        </div>
      </header>
    );
  }

  return (
    <header className="mb-4 flex items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-3">
        <MerchantLogoMark logoUrl={brand.logo_url} merchantName={link.merchant_name} size="md" />
        <div className="min-w-0">
          <h1 className="truncate text-base font-extrabold tracking-tight text-foreground">
            {link.merchant_name}
          </h1>
          <p className="mt-0.5 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <ShieldCheck
              className="h-3.5 w-3.5 shrink-0"
              style={{ color: 'var(--brand-accent, hsl(var(--primary)))' }}
              aria-hidden="true"
            />
            <span className="truncate">{trustBadge}</span>
          </p>
        </div>
      </div>
      <Link
        href={previewMode ? '#' : altLocaleHref}
        className="flex min-h-[38px] min-w-[42px] shrink-0 items-center justify-center rounded-xl border border-border/80 bg-card px-3 text-xs font-semibold text-foreground shadow-sm transition hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {langSwitchLabel}
      </Link>
    </header>
  );
}

function CancelRow({
  strings,
  className,
  onClick,
}: {
  strings: CheckoutStrings;
  className: string;
  onClick: () => void;
}) {
  return (
    <div className={`items-center justify-between gap-3 text-xs ${className}`}>
      <span className="text-muted-foreground">{strings.cancelPrompt}</span>
      <button
        type="button"
        onClick={onClick}
        className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 border border-border px-3.5 font-bold text-foreground transition hover:border-destructive/50 hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        style={{ borderRadius: 'calc(var(--brand-radius, 1rem) * 0.75)' }}
      >
        <Undo2 className="h-4 w-4" aria-hidden="true" />
        {strings.cancelAndReturn}
      </button>
    </div>
  );
}

export function CheckoutView({
  initialLink,
  initialSecondsLeft,
  locale,
  previewMode = false,
}: {
  initialLink: PublicPaymentLink;
  initialSecondsLeft?: number;
  locale: CheckoutLocale;
  previewMode?: boolean;
}) {
  const strings = getCheckoutStrings(locale);
  const { link, secondsLeft, totalSeconds, phase, checkingState, checkNow, cancelPayment } = usePaymentStatus({
    initialLink,
    initialSecondsLeft,
    previewMode,
  });
  const [copiedCard, setCopiedCard] = React.useState(false);
  const [qrOpen, setQrOpen] = React.useState(false);
  const [bankSheetOpen, setBankSheetOpen] = React.useState(false);
  const [cancelOpen, setCancelOpen] = React.useState(false);

  const brand = normalizeBrand(link.brand);
  const brandVars = React.useMemo(() => buildBrandCssVariables(brand), [brand]);
  const isRtl = locale === 'fa';

  React.useEffect(() => {
    document.documentElement.dir = isRtl ? 'rtl' : 'ltr';
    document.documentElement.lang = locale;
  }, [isRtl, locale]);

  async function copyCardToClipboard() {
    const latinDigits = toLatinClipboardDigits(link.card_number);
    try {
      await navigator.clipboard.writeText(latinDigits || link.card_number);
      setCopiedCard(true);
      setTimeout(() => setCopiedCard(false), 2000);
    } catch {
      setCopiedCard(false);
    }
  }

  async function cancelAndReturn(): Promise<boolean> {
    const cancelled = await cancelPayment();
    const shopUrl = resolveSafeCallback(link);
    if (cancelled && shopUrl) window.location.assign(shopUrl);
    return cancelled;
  }

  const rootWrapperStyle: React.CSSProperties = {
    ...brandVars,
    ...(brand.bg ? { backgroundColor: brand.bg } : {}),
    fontSize: 'calc(1rem * var(--brand-font-scale, 1))',
  };

  if (link.status === 'paid') {
    return (
      <div style={rootWrapperStyle} className="bg-checkout-ambient min-h-screen w-full">
        <PaidSuccessCard link={link} locale={locale} strings={strings} previewMode={previewMode} />
      </div>
    );
  }

  if (link.status === 'paid_review') {
    return (
      <div style={rootWrapperStyle} className="bg-checkout-ambient min-h-screen w-full">
        <PaidReviewCard link={link} locale={locale} strings={strings} />
      </div>
    );
  }

  if (link.status === 'reversed') {
    return (
      <div style={rootWrapperStyle} className="bg-checkout-ambient min-h-screen w-full">
        <ReversedCard link={link} locale={locale} strings={strings} />
      </div>
    );
  }

  if (phase === 'final_check') {
    return (
      <div style={rootWrapperStyle} className="bg-checkout-ambient min-h-screen w-full">
        <FinalCheckCard link={link} locale={locale} strings={strings} />
      </div>
    );
  }

  if (link.status === 'expired' || link.status === 'cancelled') {
    return (
      <div style={rootWrapperStyle} className="bg-checkout-ambient min-h-screen w-full">
        <ExpiredTerminalCard link={link} locale={locale} strings={strings} />
      </div>
    );
  }

  const countdownBadgeClass =
    secondsLeft <= 30
      ? 'border-destructive/40 bg-destructive/10 text-destructive'
      : secondsLeft <= 120
        ? 'border-warning/40 bg-warning/10 text-warning'
        : 'border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300';

  const progressPct = Math.max(2, Math.min(100, Math.round((secondsLeft / Math.max(1, totalSeconds)) * 100)));
  const altLocaleHref = locale === 'fa' ? `/p/${link.id}?lang=en` : `/p/${link.id}`;
  const showFooter = brand.show_powered_by && !link.hide_powered_by;
  const holderName = link.card_holder_name?.trim();

  return (
    <div style={rootWrapperStyle} className="bg-checkout-ambient min-h-screen w-full">
      <main
        dir={isRtl ? 'rtl' : 'ltr'}
        className="mx-auto flex min-h-screen w-full max-w-[444px] flex-col justify-center px-4 py-6 md:max-w-[880px] md:py-10"
      >
        {/* Top Merchant Header */}
        <MerchantIdentityHeader
          link={link}
          brand={brand}
          altLocaleHref={altLocaleHref}
          langSwitchLabel={strings.langSwitchLabel}
          trustBadge={strings.trustBadge}
          previewMode={previewMode}
        />

        {/* Unified Stripe-style Checkout Sheet */}
        <section
          className="overflow-hidden border border-border/85 bg-card shadow-[0_20px_50px_-15px_rgba(15,23,42,0.12)] dark:shadow-[0_24px_60px_-15px_rgba(0,0,0,0.65)]"
          style={{ borderRadius: 'var(--brand-radius, 1.35rem)' }}
        >
          {/* Subtle top timer progress bar */}
          <div className="h-1 w-full bg-muted/60">
            <div
              className="h-full transition-all duration-1000"
              style={{
                width: `${progressPct}%`,
                backgroundColor:
                  secondsLeft <= 30
                    ? 'hsl(var(--destructive))'
                    : 'var(--brand-accent, hsl(var(--primary)))',
              }}
            />
          </div>

          <div className="grid md:grid-cols-12 md:divide-x md:divide-x-reverse md:divide-border/75">
            {/* Primary Column: Bank Card & Quick Guide */}
            <div className="flex flex-col p-5 sm:p-6 md:col-span-7">
              <div className="mb-3 flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-muted-foreground">
                  {locale === 'fa'
                    ? 'اطلاعات کارت مقصد برای انتقال وجه'
                    : 'Destination Card Details'}
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-bold tabular-nums md:hidden ${countdownBadgeClass}`}
                  aria-live="polite"
                >
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                  <span dir="ltr">{formatCountdownMmSs(secondsLeft, locale)}</span>
                </span>
              </div>

              <BankCard
                link={link}
                locale={locale}
                strings={strings}
                copied={copiedCard}
                onCopy={() => void copyCardToClipboard()}
              />

              {brand.instructions_text && (
                <div
                  className="mt-4 border border-border/75 bg-muted/35 px-3.5 py-2.5 text-xs leading-relaxed text-foreground"
                  style={{ borderRadius: 'calc(var(--brand-radius, 1rem) * 0.75)' }}
                >
                  {brand.instructions_text}
                </div>
              )}

              {/* Desktop Visible 3-Step Guide */}
              <div className="mt-5 hidden border-t border-border/70 pt-4 md:block">
                <p className="text-xs font-bold text-foreground">{strings.instructionsSummary}</p>
                <ol className="mt-2.5 space-y-2 text-xs leading-relaxed text-muted-foreground">
                  {strings.steps.map((step, idx) => (
                    <li key={step} className="flex items-start gap-2.5">
                      <span
                        className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold"
                        style={{
                          backgroundColor:
                            'color-mix(in srgb, var(--brand-accent, #059669) 14%, transparent)',
                          color: 'var(--brand-accent, hsl(var(--primary)))',
                        }}
                      >
                        {idx + 1}
                      </span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
              </div>

              <CancelRow
                strings={strings}
                className="mt-auto hidden border-t border-border/70 pt-4 md:flex"
                onClick={() => setCancelOpen(true)}
              />
            </div>

            {/* Secondary Column: Clean Amount Summary & Actions */}
            <div className="flex flex-col justify-between border-t border-border/75 p-5 sm:p-6 md:col-span-5 md:border-t-0 md:bg-muted/20">
              <div>
                {/* Desktop Timer & Order Ref Bar */}
                <div className="hidden items-center justify-between gap-2 pb-4 md:flex">
                  <span
                    className="min-w-0 truncate rounded-lg bg-muted/60 px-2.5 py-1 font-mono text-[11px] font-semibold text-foreground/80"
                    dir="ltr"
                  >
                    #{link.order_ref}
                  </span>
                  <span
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold tabular-nums ${countdownBadgeClass}`}
                    aria-live="polite"
                  >
                    <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                    <span dir="ltr">{formatCountdownMmSs(secondsLeft, locale)}</span>
                  </span>
                </div>

                <AmountPanel link={link} strings={strings} />

                {holderName && (
                  <div className="flex items-center justify-between gap-2 border-y border-border/70 py-2.5 text-xs">
                    <span className="shrink-0 text-muted-foreground">{strings.holderLabel}</span>
                    <span className="truncate font-semibold text-foreground">{holderName}</span>
                  </div>
                )}
              </div>

              {/* Clean Focused Action Stack */}
              <div className="mt-5 space-y-2.5">
                <button
                  type="button"
                  onClick={() => void copyCardToClipboard()}
                  className="flex min-h-[46px] w-full items-center justify-center gap-2 px-4 text-sm font-bold shadow-sm transition hover:opacity-95 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  style={{
                    backgroundColor: 'var(--brand-accent, hsl(var(--primary)))',
                    color: 'var(--brand-accent-fg, hsl(var(--primary-foreground)))',
                    borderRadius: 'calc(var(--brand-radius, 1rem) * 0.85)',
                  }}
                >
                  {copiedCard ? (
                    <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                  ) : (
                    <Copy className="h-4 w-4 shrink-0" aria-hidden="true" />
                  )}
                  <span>{copiedCard ? strings.copiedCard : strings.copyCard}</span>
                </button>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setQrOpen(true)}
                    className="flex min-h-[42px] items-center justify-center gap-1.5 border border-border bg-card px-3 text-xs font-semibold text-foreground shadow-sm transition hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    style={{ borderRadius: 'calc(var(--brand-radius, 1rem) * 0.85)' }}
                  >
                    <QrCode className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <span className="truncate">{strings.qrButton}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setBankSheetOpen(true)}
                    className="flex min-h-[42px] items-center justify-center gap-1.5 border border-border bg-card px-3 text-xs font-semibold text-foreground shadow-sm transition hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    style={{ borderRadius: 'calc(var(--brand-radius, 1rem) * 0.85)' }}
                  >
                    <Landmark className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <span className="truncate">{strings.openBank}</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => void checkNow()}
                  disabled={checkingState === 'checking'}
                  className="flex min-h-[44px] w-full items-center justify-center gap-2 border border-border bg-transparent px-4 py-2 text-xs font-bold text-foreground transition hover:bg-muted/70 disabled:opacity-70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  style={{ borderRadius: 'calc(var(--brand-radius, 1rem) * 0.85)' }}
                >
                  {checkingState === 'checking' ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <span
                      aria-hidden="true"
                      className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse"
                    />
                  )}
                  <span>
                    {checkingState === 'checking' ? strings.checkingPayment : strings.paidButton}
                  </span>
                </button>

                {(checkingState === 'waiting' || checkingState === 'failed') && (
                  <p role="status" className="text-center text-[11px] leading-relaxed text-muted-foreground">
                    {checkingState === 'failed' ? strings.checkFailed : strings.stillWaiting}
                  </p>
                )}

                <CancelRow
                  strings={strings}
                  className="flex border-t border-border/70 pt-3 md:hidden"
                  onClick={() => setCancelOpen(true)}
                />
              </div>
            </div>
          </div>
        </section>

        <noscript>
          <div className="mt-3 rounded-xl border border-warning/40 bg-warning/10 p-3 text-xs text-foreground">
            {strings.noscriptHint}
          </div>
        </noscript>

        {/* Mobile Instructions Accordion */}
        <details
          className="group mt-3.5 border border-border/80 bg-card px-4 py-2.5 text-xs shadow-sm md:hidden"
          style={{ borderRadius: 'var(--brand-radius, 1rem)' }}
        >
          <summary className="flex min-h-[36px] cursor-pointer list-none items-center justify-between font-semibold text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <span>{strings.instructionsSummary}</span>
            <ChevronDown className="h-4 w-4 text-muted-foreground transition group-open:rotate-180" />
          </summary>
          <ol className="mt-2 list-inside list-decimal space-y-1.5 border-t border-border/60 pt-2.5 leading-relaxed text-muted-foreground">
            {strings.steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </details>

        {/* Support & Footer Row */}
        <SupportLinks link={link} strings={strings} />

        {showFooter && (
          <footer className="mt-3 text-center text-[11px] text-muted-foreground">
            <Link href="/docs" className="inline-block py-1 hover:underline">
              {strings.poweredBy}
            </Link>
          </footer>
        )}

        {cancelOpen && (
          <CancelDialog
            strings={strings}
            onCancelPayment={cancelAndReturn}
            onClose={() => setCancelOpen(false)}
          />
        )}

        {qrOpen && (
          <QrModal
            open={qrOpen}
            onClose={() => setQrOpen(false)}
            cardNumber={link.card_number}
            totalRial={link.total_amount_rial}
            orderRef={link.order_ref}
            locale={locale}
            strings={strings}
          />
        )}

        {bankSheetOpen && (
          <BankLauncherSheet
            open={bankSheetOpen}
            onClose={() => setBankSheetOpen(false)}
            bankCode={link.bank_code}
            bankNameFa={link.bank_name_fa}
            strings={strings}
          />
        )}
      </main>
    </div>
  );
}
