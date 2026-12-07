'use client';

import type { PublicBrand, PublicPaymentLink } from '@resid/shared';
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
    <img
      src={brand.logo_url}
      alt={link.merchant_name}
      className="h-10 w-10 shrink-0 object-contain p-0.5"
      style={{ borderRadius: 'var(--brand-radius, 0.75rem)' }}
    />
  ) : (
    <div
      className="flex h-10 w-10 shrink-0 items-center justify-center font-bold"
      style={{
        backgroundColor: 'color-mix(in srgb, var(--brand-accent, #047857) 12%, transparent)',
        color: 'var(--brand-accent, #047857)',
        borderRadius: 'var(--brand-radius, 0.75rem)',
      }}
    >
      {link.merchant_name.slice(0, 2)}
    </div>
  );

  if (brand.logo_position === 'center') {
    return (
      <header className="relative flex flex-col items-center gap-1.5 pb-3 text-center">
        <Link
          href={previewMode ? '#' : altLocaleHref}
          aria-disabled={previewMode}
          className="absolute left-0 top-0 flex min-h-[36px] min-w-[36px] items-center justify-center rounded-xl border bg-card px-2 text-xs font-semibold text-muted-foreground transition hover:bg-muted"
        >
          {langSwitchLabel}
        </Link>
        {logoBadge}
        <h1 className="text-sm font-bold text-foreground">{link.merchant_name}</h1>
        <p
          className="flex items-center gap-1 text-[11px]"
          style={{ color: 'var(--brand-accent, hsl(var(--primary)))' }}
        >
          <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{trustBadge}</span>
        </p>
      </header>
    );
  }

  return (
    <header className="flex items-center justify-between gap-2 pb-3">
      <div className="flex min-w-0 items-center gap-2.5">
        {logoBadge}
        <div className="min-w-0">
          <h1 className="truncate text-sm font-bold text-foreground">{link.merchant_name}</h1>
          <p
            className="flex items-center gap-1 text-[11px]"
            style={{ color: 'var(--brand-accent, hsl(var(--primary)))' }}
          >
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">{trustBadge}</span>
          </p>
        </div>
      </div>
      <Link
        href={previewMode ? '#' : altLocaleHref}
        className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border bg-card px-2.5 text-xs font-semibold text-muted-foreground transition hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
      <div style={rootWrapperStyle} className="min-h-screen w-full">
        <PaidSuccessCard link={link} locale={locale} strings={strings} previewMode={previewMode} />
      </div>
    );
  }

  if (link.status === 'paid_review') {
    return (
      <div style={rootWrapperStyle} className="min-h-screen w-full">
        <PaidReviewCard link={link} locale={locale} strings={strings} />
      </div>
    );
  }

  if (link.status === 'expired' || link.status === 'cancelled') {
    return (
      <div style={rootWrapperStyle} className="min-h-screen w-full">
        <ExpiredTerminalCard link={link} locale={locale} strings={strings} />
      </div>
    );
  }

  const countdownUrgencyClass =
    secondsLeft <= 30
      ? 'border-destructive/40 bg-destructive/10 text-destructive'
      : secondsLeft <= 120
        ? 'border-warning/40 bg-warning/10 text-warning'
        : 'border-border bg-muted/60 text-foreground';

  const altLocaleHref = locale === 'fa' ? `/p/${link.id}?lang=en` : `/p/${link.id}`;
  const safeSupportUrl = sanitizeSupportUrl(brand.support_url);
  const showFooter = brand.show_powered_by && !link.hide_powered_by;

  return (
    <div style={rootWrapperStyle} className="min-h-screen w-full">
      <main dir={isRtl ? 'rtl' : 'ltr'} className="mx-auto w-full max-w-[420px] px-4 py-4">
        {brand.logo_position === 'top' && brand.logo_url && (
          <div
            className="mb-3 flex items-center justify-center border bg-card/85 p-3 shadow-sm"
            style={{ borderRadius: 'var(--brand-radius, 1rem)' }}
          >
            <img
              src={brand.logo_url}
              alt={link.merchant_name}
              className="max-h-12 w-auto object-contain"
            />
          </div>
        )}

        <BrandMerchantHeader
          link={link}
          brand={brand}
          altLocaleHref={altLocaleHref}
          langSwitchLabel={strings.langSwitchLabel}
          trustBadge={strings.trustBadge}
          previewMode={previewMode}
        />

        {/* Hero Destination Card */}
        <section
          className="border bg-card p-4 shadow-sm"
          style={{ borderRadius: 'var(--brand-radius, 1rem)' }}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BankLogo bankCode={link.bank_code} size={32} />
              <div>
                <p className="text-xs font-semibold text-foreground">{link.bank_name_fa}</p>
                {link.card_holder_name && (
                  <p className="text-[11px] text-muted-foreground">
                    {strings.holderLabel} {link.card_holder_name}
                  </p>
                )}
              </div>
            </div>
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold tabular-nums ${countdownUrgencyClass}`}
              aria-live="polite"
            >
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{strings.countdownLabel}</span>
              <span dir="ltr">{formatCountdownMmSs(secondsLeft, locale)}</span>
            </span>
          </div>

          <div
            className="mt-3.5 border bg-muted/40 px-2.5 py-3 text-center sm:px-3"
            style={{ borderRadius: 'var(--brand-radius, 0.75rem)' }}
          >
            <p className="text-[11px] font-medium text-muted-foreground">{strings.destCardLabel}</p>
            <p
              dir="ltr"
              className="mt-1 select-all font-mono text-lg font-bold tracking-wide text-foreground tabular-nums min-[360px]:text-xl min-[360px]:tracking-wider sm:text-2xl"
            >
              {formatCardGroups(link.card_number, locale)}
            </p>
            {link.is_card_masked && (
              <p className="mt-1 text-[11px] text-muted-foreground">{strings.maskedCardHint}</p>
            )}
          </div>

          {/* Amount Focus Section */}
          <div className="mt-3.5 text-center">
            <div className="flex items-baseline justify-center gap-1.5 tabular-nums">
              <span className="text-[44px] font-extrabold leading-none tracking-tight text-foreground sm:text-5xl">
                {formatAmountNumber(link.total_toman, locale)}
              </span>
              <span className="text-base font-semibold text-muted-foreground">{strings.tomanUnit}</span>
            </div>

            <div className="mt-1.5 flex flex-wrap items-center justify-center gap-2 text-xs tabular-nums">
              <button
                type="button"
                onClick={() => void copyAmountToClipboard()}
                className="inline-flex min-h-[44px] items-center gap-1 rounded-xl px-2.5 text-muted-foreground transition hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </button>

              <span className="rounded-full bg-muted px-2.5 py-0.5 text-[11px] text-muted-foreground">
                {strings.uniqueCodeLabel}{' '}
                {locale === 'fa' ? `+${formatAmountNumber(link.code, 'fa')}` : `+${link.code}`}{' '}
                {strings.rialUnit}
              </span>
            </div>
          </div>

          {/* 3 Action Buttons Row */}
          <div className="mt-4 grid grid-cols-2 gap-1.5 min-[375px]:grid-cols-[minmax(0,1.18fr)_minmax(0,0.9fr)_minmax(0,1.06fr)] sm:gap-2">
            <button
              type="button"
              onClick={() => void copyCardToClipboard()}
              className="col-span-2 flex min-h-[44px] min-w-0 items-center justify-center gap-1 px-1.5 text-[11px] font-semibold shadow-sm transition hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring min-[375px]:col-span-1 sm:px-2 sm:text-xs"
              style={{
                backgroundColor: 'var(--brand-accent, hsl(var(--primary)))',
                color: 'var(--brand-accent-fg, hsl(var(--primary-foreground)))',
                borderRadius: 'var(--brand-radius, 0.75rem)',
              }}
            >
              {copiedCard ? (
                <Check className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" aria-hidden="true" />
              )}
              <span className="truncate">{copiedCard ? strings.copiedCard : strings.copyCard}</span>
            </button>

            <button
              type="button"
              onClick={() => setQrOpen(true)}
              className="flex min-h-[44px] min-w-0 items-center justify-center gap-1 border bg-background px-1.5 text-[11px] font-medium text-foreground transition hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:gap-1.5 sm:px-2 sm:text-xs"
              style={{ borderRadius: 'var(--brand-radius, 0.75rem)' }}
            >
              <QrCode className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" aria-hidden="true" />
              <span className="truncate">{strings.qrButton}</span>
            </button>

            <button
              type="button"
              onClick={() => setBankSheetOpen(true)}
              className="flex min-h-[44px] min-w-0 items-center justify-center gap-1 border bg-background px-1.5 text-[11px] font-medium text-foreground transition hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:gap-1.5 sm:px-2 sm:text-xs"
              style={{ borderRadius: 'var(--brand-radius, 0.75rem)' }}
            >
              <Landmark className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" aria-hidden="true" />
              <span className="truncate">{strings.openBank}</span>
            </button>
          </div>

          {/* Confirm / Poll CTA */}
          <button
            type="button"
            onClick={() => void handlePaidTap()}
            disabled={checkingState === 'checking'}
            className="mt-3 flex min-h-[46px] w-full items-center justify-center gap-2 border px-4 py-2.5 text-sm font-semibold transition disabled:opacity-70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            style={{
              borderColor: 'color-mix(in srgb, var(--brand-accent, #047857) 40%, transparent)',
              backgroundColor: 'color-mix(in srgb, var(--brand-accent, #047857) 10%, transparent)',
              color: 'var(--brand-accent, hsl(var(--primary)))',
              borderRadius: 'var(--brand-radius, 0.75rem)',
            }}
          >
            {checkingState === 'checking' && (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            )}
            <span>{checkingState === 'checking' ? strings.checkingPayment : strings.paidButton}</span>
          </button>

          {checkingState === 'waiting' && (
            <p role="status" className="mt-2 text-center text-xs text-muted-foreground">
              {strings.stillWaiting}
            </p>
          )}
        </section>

        {brand.instructions_text && (
          <div
            className="mt-3 border bg-card/90 px-4 py-3 text-xs leading-relaxed text-foreground shadow-sm"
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
          className="group mt-3 border bg-card px-4 py-2.5 text-xs shadow-sm"
          style={{ borderRadius: 'var(--brand-radius, 1rem)' }}
        >
          <summary className="flex min-h-[36px] cursor-pointer list-none items-center justify-between font-semibold text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <span>{strings.instructionsSummary}</span>
            <ChevronDown className="h-4 w-4 text-muted-foreground transition group-open:rotate-180" />
          </summary>
          <ol className="mt-2 list-inside list-decimal space-y-1.5 border-t pt-2.5 leading-relaxed text-muted-foreground">
            {strings.steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </details>

        {/* Support Row */}
        {(link.support_telegram || link.support_phone || safeSupportUrl) && (
          <div className="mt-3 flex flex-wrap items-center justify-center gap-3 text-xs text-muted-foreground">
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
