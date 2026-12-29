import type { CheckoutLocale, CheckoutStrings } from './i18n';

export function toAsciiDigits(input: string): string {
  return input
    .replace(/[۰-۹]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (ch) => String(ch.charCodeAt(0) - 0x0660));
}

export function parsePageRial(raw: string): number | null {
  const digits = toAsciiDigits(raw.trim());
  if (!/^(?:\d+|\d{1,3}(?:[,٬]\d{3})+)$/.test(digits)) return null;
  const amount = Number(digits.replace(/[,٬]/g, ''));
  return amount > 0 && Number.isSafeInteger(amount) ? amount : null;
}

export function formatRial(amountRial: number, strings: Pick<CheckoutStrings, 'rialUnit'>): string {
  return `${Math.trunc(amountRial).toLocaleString('en-US')} ${strings.rialUnit}`;
}

export function formatCardGroups(rawCard: string, _locale?: CheckoutLocale): string {
  const latin = toAsciiDigits(rawCard).replace(/\s+/g, '');
  return /^[0-9]{16}$/.test(latin)
    ? `${latin.slice(0, 4)}  ${latin.slice(4, 8)}  ${latin.slice(8, 12)}  ${latin.slice(12, 16)}`
    : latin;
}

/** Four groups to print on the card; also takes the masked form `6037-99**-****-1234`. */
export function splitCardGroups(rawCard: string): string[] {
  return (
    toAsciiDigits(rawCard)
      .replace(/[\s-]+/g, '')
      .match(/.{1,4}/g) ?? []
  );
}

export function toLatinClipboardDigits(raw: string | number): string {
  return toAsciiDigits(String(raw)).replace(/[^\d]/g, '');
}

export function formatCountdownMmSs(remainingSeconds: number, _locale?: CheckoutLocale): string {
  const safe = Math.max(0, Math.floor(remainingSeconds));
  const mins = String(Math.floor(safe / 60)).padStart(2, '0');
  const secs = String(safe % 60).padStart(2, '0');
  return `${mins}:${secs}`;
}

export function formatTimestampDisplay(iso: string | null, locale: CheckoutLocale): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  const formatted = new Intl.DateTimeFormat(
    locale === 'fa' ? 'fa-IR-u-ca-persian-nu-latn' : 'en-GB',
    {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'Asia/Tehran',
    },
  ).format(date);
  return toAsciiDigits(formatted);
}
