import { type PublicPaymentLink } from '@resid/shared';
import { Check, Copy } from 'lucide-react';
import { BankMark, getBankCardTheme } from '@/components/bank-logo';
import { splitCardGroups } from '@/lib/format';
import type { CheckoutLocale, CheckoutStrings } from '@/lib/i18n';

/** Fine engraved curves, like the security print on a plastic card. */
const ENGRAVED_CURVES = Array.from({ length: 13 }, (_, i) => {
  const y = 96 + i * 15;
  return `M-20 ${y + 60}C90 ${y - 70} 190 ${y + 70} 450 ${y - 90}`;
}).join('');

function CardSurface() {
  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full"
      viewBox="0 0 428 270"
      preserveAspectRatio="none"
      fill="none"
    >
      <defs>
        <linearGradient id="card-light" x1="0" y1="0" x2="428" y2="270" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#fff" stopOpacity="0.16" />
          <stop offset="0.45" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.2" />
        </linearGradient>
      </defs>
      <path d={ENGRAVED_CURVES} stroke="#fff" strokeOpacity="0.07" />
      <rect width="428" height="270" fill="url(#card-light)" />
    </svg>
  );
}

function EmvChip() {
  return (
    <svg viewBox="0 0 48 36" fill="none" aria-hidden="true" className="h-auto w-[11.5%] shrink-0">
      <defs>
        <linearGradient id="chip-metal" x1="0" y1="0" x2="48" y2="36" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#F3E3B3" />
          <stop offset="0.5" stopColor="#D2AE62" />
          <stop offset="1" stopColor="#A98238" />
        </linearGradient>
      </defs>
      <rect x="0.5" y="0.5" width="47" height="35" rx="6" fill="url(#chip-metal)" stroke="#8A6A2B" strokeOpacity="0.6" />
      <path
        d="M0.5 12H15M0.5 24H15M33 12H47.5M33 24H47.5M15 0.5V8C15 10 16 12 18 12H30C32 12 33 10 33 8V0.5M15 35.5V28C15 26 16 24 18 24H30C32 24 33 26 33 28V35.5M15 12V24M33 12V24"
        stroke="#6B4F1D"
        strokeOpacity="0.65"
      />
    </svg>
  );
}

function ContactlessMark() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className="h-auto w-[5.5%] text-white/80">
      <path
        d="M6 15.5c1-2.2 1-4.8 0-7M10 17.8c1.9-3.6 1.9-8 0-11.6M14 20c2.8-5 2.8-11 0-16"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Laid out like a printed card (same sides in both languages) in the ISO 85.6 x 54 mm shape. */
export function BankCard({
  link,
  locale,
  strings,
  copied,
  onCopy,
}: {
  link: PublicPaymentLink;
  locale: CheckoutLocale;
  strings: CheckoutStrings;
  copied: boolean;
  onCopy: () => void;
}) {
  const theme = getBankCardTheme(link.bank_code, link.brand.accent);
  const holderName = link.card_holder_name?.trim();
  const CopyIcon = copied ? Check : Copy;

  return (
    <div className="[container-type:inline-size]">
      <button
        type="button"
        dir="ltr"
        aria-label={strings.copyCard}
        onClick={onCopy}
        className="relative flex aspect-[1.586] w-full flex-col justify-between overflow-hidden rounded-[4cqw] p-[5.5cqw] text-white transition-transform duration-150 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        style={{
          background: `linear-gradient(125deg, ${theme.from} 0%, ${theme.via} 100%)`,
          boxShadow:
            'inset 0 1px 0 rgba(255,255,255,0.28), inset 0 0 0 1px rgba(255,255,255,0.08), 0 14px 30px -14px rgba(2,6,23,0.6)',
        }}
      >
        <CardSurface />

        <span className="relative flex w-full items-start justify-between gap-3">
          <span className="inline-flex items-center gap-1.5 text-[max(11px,2.8cqw)] font-medium text-white/85">
            <CopyIcon className="h-[1.25em] w-[1.25em]" aria-hidden="true" />
            <span dir="auto">{copied ? strings.copiedCard : strings.copyCard}</span>
          </span>
          <span className="flex min-w-0 items-center gap-[2.2cqw]">
            <span dir="auto" className="truncate text-[max(14px,4.4cqw)] font-bold">
              {locale === 'fa' ? link.bank_name_fa : link.bank_code.toUpperCase()}
            </span>
            <BankMark bankCode={link.bank_code} className="h-[9cqw] w-[9cqw] shrink-0" />
          </span>
        </span>

        <span className="relative flex w-full items-center gap-[2.5cqw]">
          <EmvChip />
          <ContactlessMark />
        </span>

        <span className="relative w-full">
          <span className="flex w-full justify-between text-[6.7cqw] font-semibold leading-none tracking-[0.08em] tabular-nums [text-shadow:0_1px_1px_rgba(0,0,0,0.35)]">
            {splitCardGroups(link.card_number).map((group, index) => (
              <span key={index}>{group}</span>
            ))}
          </span>
          {link.is_card_masked && (
            <span dir="auto" className="mt-1.5 block text-center text-[10px] text-white/80">
              {strings.maskedCardHint}
            </span>
          )}
        </span>

        <span className="relative flex min-h-[1.5em] w-full items-end justify-end text-[max(13px,4cqw)]">
          {holderName && (
            <span dir="auto" className="truncate font-semibold">
              {holderName}
            </span>
          )}
        </span>
      </button>
    </div>
  );
}
