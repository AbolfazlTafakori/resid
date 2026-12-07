import type { CheckoutLocale } from './i18n';

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'] as const;

function toAsciiDigits(input: string): string {
  return input
    .replace(/[۰-۹]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (ch) => String(ch.charCodeAt(0) - 0x0660));
}

export function toPersianDigits(input: string | number): string {
  return String(input).replace(/\d/g, (d) => PERSIAN_DIGITS[Number(d)] ?? d);
}

export function formatAmountNumber(amount: number, locale: CheckoutLocale): string {
  const grouped = Math.trunc(amount).toLocaleString('en-US');
  return locale === 'fa' ? toPersianDigits(grouped) : grouped;
}

export function formatCardGroups(rawCard: string, locale: CheckoutLocale): string {
  const latin = toAsciiDigits(rawCard).replace(/\s+/g, '');
  const cleanDigits = /^[0-9]{16}$/.test(latin)
    ? `${latin.slice(0, 4)}  ${latin.slice(4, 8)}  ${latin.slice(8, 12)}  ${latin.slice(12, 16)}`
    : latin;
  return locale === 'fa' ? toPersianDigits(cleanDigits) : cleanDigits;
}

export function toLatinClipboardDigits(raw: string | number): string {
  return toAsciiDigits(String(raw)).replace(/[^\d]/g, '');
}

export function formatCountdownMmSs(remainingSeconds: number, locale: CheckoutLocale): string {
  const safe = Math.max(0, Math.floor(remainingSeconds));
  const mins = String(Math.floor(safe / 60)).padStart(2, '0');
  const secs = String(safe % 60).padStart(2, '0');
  const str = `${mins}:${secs}`;
  return locale === 'fa' ? toPersianDigits(str) : str;
}

export function formatTimestampDisplay(iso: string | null, locale: CheckoutLocale): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat(locale === 'fa' ? 'fa-IR-u-ca-persian' : 'en-GB', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Tehran',
  }).format(date);
}
