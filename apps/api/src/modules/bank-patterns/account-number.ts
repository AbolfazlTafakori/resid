const DIRECTION_MARKS = /[\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g;

/**
 * "حساب9854948015", "حساب:710…", "به حساب 204-8100", "حساب ***1234". A number that continues as an
 * amount, date or time, or that carries a currency, is not an account.
 */
const ACCOUNT_NUMBER =
  /(?<!(?:مانده|موجودی)[ \t]{0,3})(?:حساب|سپرده)(?:[ \t]{0,3}(?:به[ \t]{1,3})?شماره)?[ \t]{0,3}:?[ \t]{0,3}([\d*xX][\d*xX.-]{2,30}[\d*xX])(?![\d,٬،:/-]|[ \t]{0,3}(?:ریال|تومان|تومن))/u;

const MIN_KNOWN_DIGITS = 4;
const MIN_SHEBA_DIGITS = 8;

export interface AccountOwner {
  accountNumber: string | null;
  sheba: string;
}

/** The merchant's own account named in a bank message: digits, with `*` for a masked part. */
export function readAccountNumber(normalizedBody: string): string | undefined {
  const raw = ACCOUNT_NUMBER.exec(normalizedBody.replace(DIRECTION_MARKS, ''))?.[1];
  if (!raw) return undefined;
  const account = raw.replace(/[.-]/g, '').replace(/[*xX]+/g, '*');
  return account.replace(/\*/g, '').length >= MIN_KNOWN_DIGITS ? account : undefined;
}

function withoutLeadingZeros(digits: string): string {
  return digits.replace(/^0+/, '');
}

function isPartialMatch(registered: string, inMessage: string): boolean {
  if (!inMessage.includes('*')) {
    return registered.endsWith(inMessage) || inMessage.endsWith(registered);
  }
  const parts = inMessage.split('*');
  return registered.startsWith(parts[0] ?? '') && registered.endsWith(parts[parts.length - 1] ?? '');
}

/** An IBAN ends with the account number at the banks that print the plain account in their SMS. */
function isInSheba(owner: AccountOwner, inMessage: string): boolean {
  const digits = withoutLeadingZeros(inMessage);
  return (
    !owner.accountNumber && /^\d+$/.test(digits) && digits.length >= MIN_SHEBA_DIGITS &&
    owner.sheba.endsWith(digits)
  );
}

/** Cards the account in a message belongs to; an exact number always beats a shortened one. */
export function findCardsByAccount<T extends AccountOwner>(cards: T[], inMessage: string): T[] {
  const wanted = withoutLeadingZeros(inMessage);
  const exact = cards.filter(
    (card) =>
      (card.accountNumber && withoutLeadingZeros(card.accountNumber) === wanted) ||
      isInSheba(card, inMessage),
  );
  if (exact.length > 0) return exact;
  return cards.filter(
    (card) => card.accountNumber && isPartialMatch(card.accountNumber, inMessage),
  );
}
