'use client';

import { findBankEntry, type PublicBrand, type PublicPaymentLink } from '@resid/shared';
import {
  Check,
  ChevronDown,
  Clock,
  Copy,
  Globe,
  Landmark,
  Loader2,
  Phone,
  QrCode,
  Send,
  ShieldCheck,
} from 'lucide-react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import * as React from 'react';
import { BankLogo } from '@/components/bank-logo';
import {
  ExpiredTerminalCard,
  PaidReviewCard,
  PaidSuccessCard,
} from '@/components/terminal-views';
import { buildBrandCssVariables, normalizeBrand, sanitizeSupportUrl } from '@/lib/brand-theme';
import {
  formatAmountNumber,
  formatCardGroups,
  formatCountdownMmSs,
  toLatinClipboardDigits,
} from '@/lib/format';
import { type CheckoutLocale, getCheckoutStrings } from '@/lib/i18n';

const BankLauncherSheet = dynamic(
  () => import('@/components/bank-launcher-sheet').then((m) => m.BankLauncherSheet),
  { ssr: false },
);
const QrModal = dynamic(() => import('@/components/qr-modal').then((m) => m.QrModal), {
  ssr: false,
});

interface PollPayload {
  changed?: boolean;
  status?: 'pending' | 'paid' | 'paid_review' | 'expired' | 'cancelled';
  paid_at?: string | null;
  expires_at?: string;
  updated_at?: string;
  total_rial?: number;
  signed_callback_url?: string | null;
}

function BrandMerchantHeader({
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
  const logoBadge = brand.logo_url ? (
    <div
      className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden border border-border/80 bg-white p-1 shadow-sm"
      style={{ borderRadius: 'var(--brand-radius, 0.75rem)' }}
    >
      <img src={brand.logo_url} alt={link.merchant_name} className="h-full w-full object-contain" />
    </div>
  ) : (
    <div
      className="flex h-11 w-11 shrink-0 items-center justify-center font-bold ring-1 ring-inset"
      style={{
        backgroundColor: 'color-mix(in srgb, var(--brand-accent, #047857) 12%, transparent)',
        color: 'var(--brand-accent, #047857)',
        borderColor: 'color-mix(in srgb, var(--brand-accent, #047857) 25%, transparent)',
        borderRadius: 'var(--brand-radius, 0.75rem)',
      }}
    >
      {link.merchant_name.slice(0, 2)}
    </div>
  );

  if (brand.logo_position === 'center') {
    return (
      <header className="relative flex flex-col items-center gap-1.5 pb-4 text-center">
        <Link
          href={previewMode ? '#' : altLocaleHref}
          aria-disabled={previewMode}
          className="absolute start-0 top-0 flex min-h-[36px] min-w-[40px] items-center justify-center rounded-xl border border-border/80 bg-card px-2.5 text-xs font-semibold text-muted-foreground shadow-sm transition hover:bg-muted"
        >
          {langSwitchLabel}
        </Link>
        {logoBadge}
        <h1 className="mt-0.5 text-sm font-bold tracking-tight text-foreground">
          {link.merchant_name}
        </h1>
        <p
          className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium"
          style={{
            backgroundColor: 'color-mix(in srgb, var(--brand-accent, #047857) 10%, transparent)',
            color: 'var(--brand-accent, hsl(var(--primary)))',
          }}
        >
          <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{trustBadge}</span>
        </p>
      </header>
    );
  }

  return (
    <header className="flex items-center justify-between gap-2 pb-4">
      <div className="flex min-w-0 items-center gap-2.5">
        {logoBadge}
        <div className="min-w-0">
          <h1 className="truncate text-sm font-bold tracking-tight text-foreground">
            {link.merchant_name}
          </h1>
          <p
            className="mt-0.5 flex items-center gap-1 text-[11px] font-medium"
            style={{ color: 'var(--brand-accent, hsl(var(--primary)))' }}
          >
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">{trustBadge}</span>
          </p>
        </div>
      </div>
      <Link
        href={previewMode ? '#' : altLocaleHref}
        className="flex min-h-[40px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border border-border/80 bg-card px-2.5 text-xs font-semibold text-muted-foreground shadow-sm transition hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {langSwitchLabel}
      </Link>
    </header>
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
  const [link, setLink] = React.useState<PublicPaymentLink>(() => ({
    ...initialLink,
    brand: normalizeBrand(initialLink.brand),
  }));
  const [copiedCard, setCopiedCard] = React.useState(false);
  const [copiedAmount, setCopiedAmount] = React.useState(false);
  const [qrOpen, setQrOpen] = React.useState(false);
  const [bankSheetOpen, setBankSheetOpen] = React.useState(false);
  const [checkingState, setCheckingState] = React.useState<'idle' | 'checking' | 'waiting'>('idle');
  const [secondsLeft, setSecondsLeft] = React.useState(() =>
    initialSecondsLeft !== undefined
      ? Math.max(0, initialSecondsLeft)
      : Math.max(0, Math.floor((Date.parse(initialLink.expires_at) - Date.now()) / 1000)),
  );

  const brand = normalizeBrand(link.brand);
  const brandVars = React.useMemo(() => buildBrandCssVariables(brand), [brand]);
  const isRtl = locale === 'fa';
  const bankEntry = findBankEntry(link.bank_code);
  const bankHex = bankEntry?.accentHex ?? '#047857';

  React.useEffect(() => {
    document.documentElement.dir = isRtl ? 'rtl' : 'ltr';
    document.documentElement.lang = locale;
  }, [isRtl, locale]);

  React.useEffect(() => {
    if (previewMode || link.status !== 'pending') return;
    const interval = setInterval(() => {
      const next = Math.max(0, Math.floor((Date.parse(link.expires_at) - Date.now()) / 1000));
      setSecondsLeft(next);
      if (next <= 0) {
        setLink((prev) => (prev.status === 'pending' ? { ...prev, status: 'expired' } : prev));
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [link.expires_at, link.status, previewMode]);

  const applyPollUpdate = React.useCallback((payload: PollPayload) => {
    if (!payload.status) return;
    const nextStatus = payload.status;
    setLink((prev) => ({
      ...prev,
      status: nextStatus,
      paid_at: payload.paid_at ?? prev.paid_at,
      updated_at: payload.updated_at ?? prev.updated_at,
      signed_callback_url: payload.signed_callback_url ?? prev.signed_callback_url,
    }));
  }, []);

  React.useEffect(() => {
    if (previewMode || (link.status !== 'pending' && link.status !== 'paid_review')) return;
    const controller = new AbortController();

    async function runLoop() {
      let cursor = link.updated_at;
      const isStopped = (): boolean => controller.signal.aborted;
      await new Promise((r) => setTimeout(r, 1800));
      while (!isStopped()) {
        try {
          const res = await fetch(
            `/api/poll/${encodeURIComponent(link.id)}?after=${encodeURIComponent(cursor)}`,
            { cache: 'no-store', signal: controller.signal },
          );
          if (isStopped()) break;
          if (res.status === 200) {
            const payload = (await res.json()) as PollPayload;
            if (payload.updated_at) cursor = payload.updated_at;
            applyPollUpdate(payload);
            if (payload.status && payload.status !== 'pending' && payload.status !== 'paid_review') {
              break;
            }
          }
          if (link.status === 'paid_review') {
            await new Promise((r) => setTimeout(r, 4000));
          }
        } catch {
          if (isStopped()) break;
          await new Promise((r) => setTimeout(r, 3000));
        }
      }
    }
    void runLoop();
    return () => {
      controller.abort();
    };
  }, [applyPollUpdate, link.id, link.status, link.updated_at, previewMode]);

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

  async function copyAmountToClipboard() {
    const latinAmount = String(link.total_amount_rial);
    try {
      await navigator.clipboard.writeText(latinAmount);
      setCopiedAmount(true);
      setTimeout(() => setCopiedAmount(false), 2000);
    } catch {
      setCopiedAmount(false);
    }
  }

  async function handlePaidTap() {
    if (previewMode) {
      setCheckingState('waiting');
      return;
    }
    setCheckingState('checking');
    try {
      const res = await fetch(
        `/api/poll/${encodeURIComponent(link.id)}?wait_ms=2500&after=${encodeURIComponent(link.updated_at)}`,
        { cache: 'no-store' },
      );
      if (res.status === 200) {
        const payload = (await res.json()) as PollPayload;
        applyPollUpdate(payload);
        if (payload.status && payload.status !== 'pending') {
          setCheckingState('idle');
          return;
        }
      }
      setCheckingState('waiting');
    } catch {
      setCheckingState('waiting');
    }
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

  if (link.status === 'expired' || link.status === 'cancelled') {
    return (
      <div style={rootWrapperStyle} className="bg-checkout-ambient min-h-screen w-full">
        <ExpiredTerminalCard link={link} locale={locale} strings={strings} />
      </div>
    );
  }

  const countdownUrgencyClass =
    secondsLeft <= 30
      ? 'border-red-300/60 bg-red-500/20 text-white'
      : secondsLeft <= 120
        ? 'border-amber-300/60 bg-amber-500/20 text-white'
        : 'border-white/25 bg-black/25 text-white';

  const altLocaleHref = locale === 'fa' ? `/p/${link.id}?lang=en` : `/p/${link.id}`;
  const safeSupportUrl = sanitizeSupportUrl(brand.support_url);
  const showFooter = brand.show_powered_by && !link.hide_powered_by;

  return (
    <div style={rootWrapperStyle} className="bg-checkout-ambient min-h-screen w-full">
      <main dir={isRtl ? 'rtl' : 'ltr'} className="mx-auto w-full max-w-[436px] px-4 py-5 sm:py-7">
        <BrandMerchantHeader
          link={link}
          brand={brand}
          altLocaleHref={altLocaleHref}
          langSwitchLabel={strings.langSwitchLabel}
          trustBadge={strings.trustBadge}
          previewMode={previewMode}
        />

        {/* Main Checkout Card */}
        <section
          className="overflow-hidden border border-border/80 bg-card p-4 shadow-[0_8px_30px_rgba(15,23,42,0.06)] dark:shadow-[0_12px_36px_rgba(0,0,0,0.45)] sm:p-5"
          style={{ borderRadius: 'var(--brand-radius, 1.25rem)' }}
        >
          {/* Sleek Virtual Bank Card Face */}
          <div
            role="button"
            tabIndex={0}
            aria-label={strings.copyCard}
            onClick={() => void copyCardToClipboard()}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                void copyCardToClipboard();
              }
            }}
            className="group relative cursor-pointer overflow-hidden p-4 text-white shadow-md transition-transform active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            style={{
              borderRadius: 'calc(var(--brand-radius, 1rem) * 0.9)',
              background: `linear-gradient(135deg, ${bankHex} 0%, color-mix(in srgb, ${bankHex} 60%, #090d16) 100%)`,
            }}
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -left-10 -top-12 h-36 w-36 rounded-full bg-white/15 blur-2xl"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-10 right-6 h-28 w-28 rounded-full bg-black/20 blur-2xl"
            />

            <div className="relative flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="rounded-xl bg-white/95 p-0.5 shadow-sm">
                  <BankLogo bankCode={link.bank_code} size={30} />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-white">{link.bank_name_fa}</p>
                  {link.card_holder_name ? (
                    <p className="truncate text-[11px] text-white/80">
                      {strings.holderLabel} {link.card_holder_name}
                    </p>
                  ) : (
                    <p className="text-[10px] text-white/75">{strings.destCardLabel}</p>
                  )}
                </div>
              </div>

              <span
                className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold backdrop-blur-sm tabular-nums ${countdownUrgencyClass}`}
                aria-live="polite"
              >
                <Clock className="h-3 w-3" aria-hidden="true" />
                <span dir="ltr">{formatCountdownMmSs(secondsLeft, locale)}</span>
              </span>
            </div>

            <div className="relative mt-5 flex items-center justify-between gap-2">
              <svg
                width="30"
                height="22"
                viewBox="0 0 36 26"
                fill="none"
                aria-hidden="true"
                className="shrink-0 opacity-90"
              >
                <rect
                  x="0.75"
                  y="0.75"
                  width="34.5"
                  height="24.5"
                  rx="4.25"
                  fill="#FBBF24"
                  fillOpacity="0.28"
                  stroke="#FDE68A"
                  strokeOpacity="0.75"
                  strokeWidth="1.2"
                />
                <path
                  d="M12 1V25M24 1V25M1 9H12M1 17H12M24 9H35M24 17H35"
                  stroke="#FDE68A"
                  strokeOpacity="0.65"
                  strokeWidth="1"
                />
              </svg>
              <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-medium text-white/95 backdrop-blur-sm">
                {copiedCard ? (
                  <>
                    <Check className="h-3 w-3" aria-hidden="true" />
                    <span>{strings.copiedCard}</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" aria-hidden="true" />
                    <span>{strings.destCardLabel}</span>
                  </>
                )}
              </span>
            </div>

            <p
              dir="ltr"
              className="relative mt-2.5 select-all text-center font-mono text-lg font-extrabold tracking-widest text-white tabular-nums min-[360px]:text-xl sm:text-[22px]"
            >
              {formatCardGroups(link.card_number, locale)}
            </p>
            {link.is_card_masked && (
              <p className="relative mt-1.5 text-center text-[10px] text-white/80">
                {strings.maskedCardHint}
              </p>
            )}
          </div>

          {/* Amount Focus Well */}
          <div
            className="mt-4 border border-border/75 bg-muted/35 px-4 py-4 text-center"
            style={{ borderRadius: 'calc(var(--brand-radius, 1rem) * 0.85)' }}
          >
            <div className="flex items-baseline justify-center gap-1.5 tabular-nums">
              <span className="text-[40px] font-extrabold leading-none tracking-tight text-foreground sm:text-[44px]">
                {formatAmountNumber(link.total_toman, locale)}
              </span>
              <span className="text-sm font-bold text-muted-foreground">{strings.tomanUnit}</span>
            </div>

            <div className="mt-2.5 flex flex-wrap items-center justify-center gap-2 text-xs tabular-nums">
              <button
                type="button"
                onClick={() => void copyAmountToClipboard()}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-border/80 bg-card px-3 py-1 font-medium text-foreground shadow-sm transition hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                aria-label={strings.copyAmount}
              >
                <span>
                  {formatAmountNumber(link.total_amount_rial, locale)} {strings.rialUnit}
                </span>
                {copiedAmount ? (
                  <Check
                    className="h-3.5 w-3.5"
                    style={{ color: 'var(--brand-accent, hsl(var(--primary)))' }}
                    aria-hidden="true"
                  />
                ) : (
                  <Copy className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                )}
              </button>

              <span className="rounded-full bg-muted px-2.5 py-1 text-[11px] font-medium text-muted-foreground">
                {strings.uniqueCodeLabel}{' '}
                {locale === 'fa' ? `+${formatAmountNumber(link.code, 'fa')}` : `+${link.code}`}{' '}
                {strings.rialUnit}
              </span>
            </div>
          </div>

          {/* Ergonomic Action Stack */}
          <div className="mt-4 space-y-2.5">
            <button
              type="button"
              onClick={() => void copyCardToClipboard()}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 px-4 text-sm font-bold shadow-sm transition hover:opacity-95 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              style={{
                backgroundColor: 'var(--brand-accent, hsl(var(--primary)))',
                color: 'var(--brand-accent-fg, hsl(var(--primary-foreground)))',
                borderRadius: 'var(--brand-radius, 0.85rem)',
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
                className="flex min-h-[44px] items-center justify-center gap-1.5 border border-border/80 bg-background px-3 text-xs font-semibold text-foreground transition hover:bg-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                style={{ borderRadius: 'var(--brand-radius, 0.85rem)' }}
              >
                <QrCode className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <span className="truncate">{strings.qrButton}</span>
              </button>

              <button
                type="button"
                onClick={() => setBankSheetOpen(true)}
                className="flex min-h-[44px] items-center justify-center gap-1.5 border border-border/80 bg-background px-3 text-xs font-semibold text-foreground transition hover:bg-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                style={{ borderRadius: 'var(--brand-radius, 0.85rem)' }}
              >
                <Landmark className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <span className="truncate">{strings.openBank}</span>
              </button>
            </div>

            {/* Confirm / Poll CTA */}
            <button
              type="button"
              onClick={() => void handlePaidTap()}
              disabled={checkingState === 'checking'}
              className="flex min-h-[46px] w-full items-center justify-center gap-2 border px-4 py-2.5 text-xs font-bold transition disabled:opacity-70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
              style={{
                borderColor: 'color-mix(in srgb, var(--brand-accent, #047857) 35%, transparent)',
                backgroundColor: 'color-mix(in srgb, var(--brand-accent, #047857) 10%, transparent)',
                color: 'var(--brand-accent, hsl(var(--primary)))',
                borderRadius: 'var(--brand-radius, 0.85rem)',
              }}
            >
              {checkingState === 'checking' ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <span
                  aria-hidden="true"
                  className="h-2 w-2 rounded-full animate-pulse"
                  style={{ backgroundColor: 'var(--brand-accent, hsl(var(--primary)))' }}
                />
              )}
              <span>{checkingState === 'checking' ? strings.checkingPayment : strings.paidButton}</span>
            </button>

            {checkingState === 'waiting' && (
              <p role="status" className="pt-0.5 text-center text-xs leading-relaxed text-muted-foreground">
                {strings.stillWaiting}
              </p>
            )}
          </div>
        </section>

        {brand.instructions_text && (
          <div
            className="mt-3 border border-border/80 bg-card/90 px-4 py-3 text-xs leading-relaxed text-foreground shadow-sm"
            style={{ borderRadius: 'var(--brand-radius, 1rem)' }}
          >
            {brand.instructions_text}
          </div>
        )}

        <noscript>
          <div className="mt-3 rounded-xl border border-warning/40 bg-warning/10 p-3 text-xs text-foreground">
            {strings.noscriptHint}
          </div>
        </noscript>

        {/* Instructions Accordion */}
        <details
          className="group mt-3 border border-border/80 bg-card px-4 py-2.5 text-xs shadow-sm"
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

        {/* Support Row */}
        {(link.support_telegram || link.support_phone || safeSupportUrl) && (
          <div className="mt-3.5 flex flex-wrap items-center justify-center gap-3 text-xs text-muted-foreground">
            <span>{strings.supportPrefix}</span>
            {link.support_telegram && (
              <a
                href={`https://t.me/${link.support_telegram.replace(/^@/, '')}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[36px] items-center gap-1 font-medium hover:underline"
                style={{ color: 'var(--brand-accent, hsl(var(--primary)))' }}
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{strings.supportTelegram}</span>
              </a>
            )}
            {link.support_phone && (
              <a
                href={`tel:${link.support_phone}`}
                className="inline-flex min-h-[36px] items-center gap-1 font-medium hover:underline"
                style={{ color: 'var(--brand-accent, hsl(var(--primary)))' }}
              >
                <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                <span dir="ltr">{link.support_phone}</span>
              </a>
            )}
            {safeSupportUrl && (
              <a
                href={safeSupportUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[36px] items-center gap-1 font-medium hover:underline"
                style={{ color: 'var(--brand-accent, hsl(var(--primary)))' }}
              >
                <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{strings.supportWebsite}</span>
              </a>
            )}
          </div>
        )}

        {showFooter && (
          <footer className="mt-3 text-center text-[11px] text-muted-foreground">
            <Link href="/docs" className="inline-block py-1 hover:underline">
              {strings.poweredBy}
            </Link>
          </footer>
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
