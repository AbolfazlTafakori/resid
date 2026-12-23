import { normalizeDigits } from '@resid/shared';

export function cardLast4Of(maskedCardNumber: string): string {
  return normalizeDigits(maskedCardNumber).replace(/\D/g, '').slice(-4);
}
