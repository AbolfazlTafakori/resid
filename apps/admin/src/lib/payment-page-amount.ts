import { toLatinDigits } from './format';

export function parsePageToman(raw: string): number | null {
  const digits = toLatinDigits(raw.trim());
  if (!/^(?:\d+|\d{1,3}(?:[,٬]\d{3})+)$/.test(digits)) return null;
  const amount = Number(digits.replace(/[,٬]/g, ''));
  return amount > 0 && Number.isSafeInteger(amount * 10) ? amount : null;
}
