'use client';

import { type PublicBrand, type PublicPaymentLink } from '@resid/shared';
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
  Store,
} from 'lucide-react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import * as React from 'react';
import { BankLogo, getBankCardTheme } from '@/components/bank-logo';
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
import { type CheckoutLocale, getCheckoutStrings, type CheckoutStrings } from '@/lib/i18n';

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

function RealPhysicalBankCard({
  link,
  locale,
  strings,
  copiedCard,
  onCopyCard,
}: {
  link: PublicPaymentLink;
  locale: CheckoutLocale;
  strings: CheckoutStrings;
  copiedCard: boolean;
  onCopyCard: () => void;
}) {
  const cardTheme = getBankCardTheme(link.bank_code, link.brand.accent);
  const recipientName = link.card_holder_name?.trim() || link.merchant_name;
  const holderCaption = link.card_holder_name?.trim()
    ? strings.holderLabel.replace(':', '')
    : locale === 'fa'
      ? 'پذیرنده / حساب مقصد'
      : 'Merchant Recipient';

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={strings.copyCard}
      onClick={onCopyCard}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onCopyCard();
        }
      }}
      className="card-guilloche-pattern group relative flex min-h-[214px] cursor-pointer flex-col justify-between overflow-hidden rounded-2xl p-5 text-white ring-1 ring-inset ring-white/20 transition-transform duration-150 hover:-translate-y-0.5 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      style={{
        background: `linear-gradient(135deg, ${cardTheme.from} 0%, ${cardTheme.via} 55%, ${cardTheme.to} 100%)`,
        boxShadow: '0 20px 44px -16px rgba(2, 6, 23, 0.55)',
      }}
    >
      {/* Ambient card sheen */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -start-14 -top-16 h-44 w-44 rounded-full bg-white/15 blur-2xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-16 -end-12 h-40 w-40 rounded-full bg-white/10 blur-2xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/40 to-transparent"
      />

      {/* Row 1: Bank emblem + name | Contactless & Shetab mark */}
      <div className="relative flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <BankLogo bankCode={link.bank_code} size={36} />
          <div className="min-w-0">
            <p className="truncate text-sm font-bold tracking-tight text-white">
              {link.bank_name_fa}
            </p>
            <p className="text-[10px] font-medium text-white/75">
              {locale === 'fa' ? 'کارت بانکی عضو شتاب' : 'SHETAB Banking Network'}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
            className="text-white/75"
          >
            <path
              d="M8.5 16.5C10.2 14.3 10.2 9.7 8.5 7.5M12 18.5C14.7 15.1 14.7 8.9 12 5.5M15.5 20.5C19.2 15.9 19.2 8.1 15.5 3.5"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
          </svg>
          <span className="rounded-md border border-white/20 bg-white/10 px-2 py-0.5 font-mono text-[10px] font-bold tracking-widest text-white/95 backdrop-blur-sm">
            SHETAB
          </span>
        </div>
      </div>

      {/* Row 2: Metallic EMV Chip + Tap to copy indicator */}
      <div className="relative my-3 flex items-center justify-between gap-2">
        <svg
          width="42"
          height="30"
          viewBox="0 0 44 32"
          fill="none"
          aria-hidden="true"
          className="shrink-0 drop-shadow-sm"
        >
          <defs>
            <linearGradient id="emvGold" x1="0" y1="0" x2="44" y2="32" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FEF08A" />
              <stop offset="50%" stopColor="#F59E0B" />
              <stop offset="100%" stopColor="#B45309" />
            </linearGradient>
          </defs>
          <rect
            x="0.75"
            y="0.75"
            width="42.5"
            height="30.5"
            rx="5.5"
            fill="url(#emvGold)"
            fillOpacity="0.88"
            stroke="#FEF3C7"
            strokeOpacity="0.8"
            strokeWidth="1.2"
          />
          <path
            d="M15 1V31M29 1V31M1 11H15M1 21H15M29 11H43M29 21H43M15 16H29"
            stroke="#78350F"
            strokeOpacity="0.55"
            strokeWidth="1.15"
          />
        </svg>

        <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-black/25 px-3 py-1 text-[11px] font-semibold text-white/95 backdrop-blur-md transition group-hover:bg-black/40">
          {copiedCard ? (
            <>
              <Check className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
              <span>{strings.copiedCard}</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5 text-white/80" aria-hidden="true" />
              <span>{strings.copyCard}</span>
            </>
          )}
        </span>
      </div>

      {/* Row 3: Embossed 16-digit Latin Card Number */}
      <div className="relative">
        <p
          dir="ltr"
          className="select-all whitespace-nowrap text-center font-mono text-[16px] font-bold tracking-[0.1em] text-white tabular-nums drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)] min-[375px]:text-[18px] min-[375px]:tracking-[0.12em] sm:text-[21px] sm:tracking-[0.14em]"
        >
          {formatCardGroups(link.card_number, locale)}
        </p>
        {link.is_card_masked && (
          <p className="mt-1 text-center text-[10px] text-white/80">{strings.maskedCardHint}</p>
        )}
      </div>

      {/* Row 4: Prominent Cardholder / Recipient Name Footer */}
      <div className="relative mt-3 flex items-end justify-between gap-3 border-t border-white/15 pt-2.5">
        <div className="min-w-0">
          <p className="text-[10px] font-medium text-white/70">{holderCaption}</p>
          <p className="truncate text-[13px] font-bold tracking-tight text-white">
            {recipientName}
          </p>
        </div>
        <span className="shrink-0 rounded-md bg-white/12 px-2 py-0.5 text-[10px] font-semibold text-white/90">
          {locale === 'fa' ? 'کارت مقصد' : 'Destination'}
        </span>
      </div>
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

  const countdownBadgeClass =
    secondsLeft <= 30
      ? 'border-destructive/40 bg-destructive/10 text-destructive'
      : secondsLeft <= 120
        ? 'border-warning/40 bg-warning/10 text-warning'
        : 'border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300';

  const progressPct = Math.max(2, Math.min(100, Math.round((secondsLeft / 900) * 100)));
  const altLocaleHref = locale === 'fa' ? `/p/${link.id}?lang=en` : `/p/${link.id}`;
  const safeSupportUrl = sanitizeSupportUrl(brand.support_url);
  const showFooter = brand.show_powered_by && !link.hide_powered_by;
  const recipientName = link.card_holder_name?.trim() || link.merchant_name;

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
            {/* Primary Column: Real Physical Bank Card & Quick Guide */}
            <div className="p-5 sm:p-6 md:col-span-7">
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

              <RealPhysicalBankCard
                link={link}
                locale={locale}
                strings={strings}
                copiedCard={copiedCard}
                onCopyCard={() => void copyCardToClipboard()}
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
            </div>

            {/* Secondary Column: Clean Amount Summary & Actions */}
            <div className="flex flex-col justify-between border-t border-border/75 p-5 sm:p-6 md:col-span-5 md:border-t-0 md:bg-muted/20">
              <div>
                {/* Desktop Timer & Order Ref Bar */}
                <div className="hidden items-center justify-between gap-2 pb-4 md:flex">
                  <span
                    className="inline-flex items-center rounded-lg bg-muted/60 px-2.5 py-1 font-mono text-[11px] font-semibold text-foreground/80"
                    dir="ltr"
                  >
                    #{link.order_ref}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold tabular-nums ${countdownBadgeClass}`}
                    aria-live="polite"
                  >
                    <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                    <span dir="ltr">{formatCountdownMmSs(secondsLeft, locale)}</span>
                  </span>
                </div>

                {/* Single-Row Aligned Amount Header */}
                {(() => {
                  const hasExactToman = link.total_amount_rial % 10 === 0;
                  return (
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 pb-4">
                      <span className="text-xs font-semibold text-muted-foreground">
                        {locale === 'fa' ? 'مبلغ قابل پرداخت' : 'Payable Total'}
                      </span>
                      <div className="flex items-baseline gap-1.5 tabular-nums">
                        <span className="text-2xl font-extrabold tracking-tight text-foreground sm:text-[26px]">
                          {formatAmountNumber(
                            hasExactToman ? link.total_toman : link.total_amount_rial,
                            locale,
                          )}
                        </span>
                        <span className="text-xs font-bold text-muted-foreground sm:text-sm">
                          {hasExactToman ? strings.tomanUnit : strings.rialUnit}
                        </span>
                      </div>
                    </div>
                  );
                })()}

                {/* Hairline Specification Table */}
                <div className="divide-y divide-border/70 border-y border-border/70 text-xs tabular-nums">
                  <div className="flex items-center justify-between gap-2 py-2.5">
                    <span className="text-muted-foreground">
                      {locale === 'fa' ? 'مبلغ دقیق به ریال' : 'Exact Rial Total'}
                    </span>
                    <button
                      type="button"
                      onClick={() => void copyAmountToClipboard()}
                      aria-label={strings.copyAmount}
                      className="inline-flex items-center gap-1.5 rounded-lg py-0.5 ps-2 font-bold text-foreground transition hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {copiedAmount ? (
                        <Check
                          className="h-3.5 w-3.5"
                          style={{ color: 'var(--brand-accent, hsl(var(--primary)))' }}
                          aria-hidden="true"
                        />
                      ) : (
                        <Copy className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                      )}
                      <span>
                        {formatAmountNumber(link.total_amount_rial, locale)} {strings.rialUnit}
                      </span>
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2 py-2.5">
                    <span className="text-muted-foreground">
                      {strings.uniqueCodeLabel.replace(':', '')}
                    </span>
                    <span
                      className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                      style={{
                        backgroundColor:
                          'color-mix(in srgb, var(--brand-accent, #059669) 12%, transparent)',
                        color: 'var(--brand-accent, hsl(var(--primary)))',
                      }}
                    >
                      {link.total_amount_rial % 10 === 0 && link.code % 10 === 0 ? (
                        <>
                          <span dir="ltr">
                            +{formatAmountNumber(Math.trunc(link.code / 10), locale)}
                          </span>
                          <span>{strings.tomanUnit}</span>
                        </>
                      ) : (
                        <>
                          <span dir="ltr">+{formatAmountNumber(link.code, locale)}</span>
                          <span>{strings.rialUnit}</span>
                        </>
                      )}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 py-2.5">
                    <span className="text-muted-foreground">
                      {strings.holderLabel.replace(':', '')}
                    </span>
                    <span className="truncate font-semibold text-foreground">{recipientName}</span>
                  </div>
                </div>

                <p className="mt-2.5 text-[11px] leading-relaxed text-muted-foreground">
                  {locale === 'fa'
                    ? 'لطفاً مبلغ بالا را دقیقاً و بدون رند کردن واریز کنید تا سفارش بلافاصله تایید شود.'
                    : 'Transfer the exact total above without rounding for instant automated confirmation.'}
                </p>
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
                  onClick={() => void handlePaidTap()}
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

                {checkingState === 'waiting' && (
                  <p role="status" className="text-center text-[11px] leading-relaxed text-muted-foreground">
                    {strings.stillWaiting}
                  </p>
                )}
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
        {(link.support_telegram || link.support_phone || safeSupportUrl) && (
          <div className="mt-4 flex flex-wrap items-center justify-center gap-3 text-xs text-muted-foreground">
            <span>{strings.supportPrefix}</span>
            {link.support_telegram && (
              <a
                href={`https://t.me/${link.support_telegram.replace(/^@/, '')}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-border/70 bg-card px-3 py-1 font-medium text-foreground shadow-sm transition hover:bg-muted"
              >
                <Send
                  className="h-3.5 w-3.5"
                  style={{ color: 'var(--brand-accent, hsl(var(--primary)))' }}
                  aria-hidden="true"
                />
                <span>{strings.supportTelegram}</span>
              </a>
            )}
            {link.support_phone && (
              <a
                href={`tel:${link.support_phone}`}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-border/70 bg-card px-3 py-1 font-medium text-foreground shadow-sm transition hover:bg-muted"
              >
                <Phone
                  className="h-3.5 w-3.5"
                  style={{ color: 'var(--brand-accent, hsl(var(--primary)))' }}
                  aria-hidden="true"
                />
                <span dir="ltr">{link.support_phone}</span>
              </a>
            )}
            {safeSupportUrl && (
              <a
                href={safeSupportUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-border/70 bg-card px-3 py-1 font-medium text-foreground shadow-sm transition hover:bg-muted"
              >
                <Globe
                  className="h-3.5 w-3.5"
                  style={{ color: 'var(--brand-accent, hsl(var(--primary)))' }}
                  aria-hidden="true"
                />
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
