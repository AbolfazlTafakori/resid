import { isPersonalMobileSender, normalizeDigits } from '@resid/shared';

/** One comparable form for `0912…`, `98912…` and `+98912…`; bank sender names are case-insensitive. */
export function canonicalSender(sender: string): string {
  if (isPersonalMobileSender(sender)) {
    return `0${normalizeDigits(sender).replace(/\D/g, '').slice(-10)}`;
  }
  return sender.trim().toLowerCase();
}
