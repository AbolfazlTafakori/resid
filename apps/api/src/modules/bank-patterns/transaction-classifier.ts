import {
  type BankPatternFields,
  type FailureReason,
  normalizeBankText,
  type TransactionKind,
} from '@resid/shared';

export interface TransactionClassification {
  kind: TransactionKind;
  reason: FailureReason | null;
}

type KeywordFields = Pick<BankPatternFields, 'creditKeywords' | 'debitKeywords'>;

/** ZWNJ/ZWJ and bidi marks, tatweel and whitespace: none of them may hide a keyword. */
const IGNORABLE = String.raw`[\s\u200B-\u200F\u0640]`;
const IGNORABLE_RUN = new RegExp(`${IGNORABLE}+`, 'gu');

function compact(text: string): string {
  return text.replace(IGNORABLE_RUN, '');
}

/**
 * Matches phrases only as whole words. Needed where space-insensitive substring matching would
 * misfire: "وارد شد" contains "ردشد", "سودابه" contains "سود", "از حساب شماره" contains "از حساب شما".
 */
function wholeWords(...phrases: string[]): RegExp {
  const alternatives = phrases.map((phrase) => phrase.split(' ').join(`${IGNORABLE}*`)).join('|');
  return new RegExp(`(?<![\\p{L}\\p{M}])(?:${alternatives})(?![\\p{L}\\p{M}])`, 'u');
}

const OTP_KEYWORDS = ['رمزپویا', 'رمزدوم', 'رمزیکبارمصرف', 'کدتایید', 'کدتأیید', 'کدورود'];
const OTP_CODE = /(?<!\p{L})رمز[ \t]*:?[ \t]*\d{4,8}(?!\d)/u;
const REVERSAL_KEYWORDS = ['برگشت', 'مرجوع', 'ابطال', 'لغوشد', 'لغوگردید'];
const FAILED_KEYWORDS = ['ناموفق', 'عدمموفقیت'];
const REJECTED_PHRASE = wholeWords('رد شد', 'رد شده', 'رد گردید');
const PENDING_KEYWORDS = ['درانتظار', 'علیالحساب', 'مسدود'];

const STRONG_DEBIT_KEYWORDS = ['برداشت', 'خرید', 'پرداختقبض'];
const STRONG_DEBIT_PHRASES = wholeWords(
  'کسر از',
  'کسر شد',
  'کسر گردید',
  'از حساب شما',
  'از کارت شما',
  'از سپرده شما',
);
/** These also describe where an incoming transfer came from, so alone they prove nothing. */
const SOURCE_DEBIT_KEYWORDS = ['انتقالاز', 'انتقالوجهاز'];
const SOURCE_DEBIT_PHRASES = wholeWords('انتقال از', 'انتقال وجه از');
const OWN_DESTINATION = wholeWords('به کارت شما', 'به حساب شما');
/** A balance caption that would otherwise read as a withdrawal. */
const WITHDRAWABLE_BALANCE = /(?:مانده|موجودی)[\s\u200C]*قابل[\s\u200C]*برداشت/gu;

/**
 * Free text typed by the payer: it must neither prove nor disprove a deposit. "شرح: واریز …" is the
 * bank's own name for the transaction, so it stays.
 */
const PAYER_TEXT =
  /(?<!\p{L})(?:بابت|(?:شرح|توضیحات)(?![ \t]*:?[ \t]*واریز(?!\p{L})))(?!\p{L})[^\n]*/gu;
/** "جهت واریز به …" states the purpose of an outgoing transfer. */
const OUTGOING_PURPOSE = /(?<!\p{L})(?:جهت|برای)[ \t]+واریز(?!\p{L})/gu;
const BANK_HEADER = /(?<!\p{L})(?:بانک|موسسه)[ \t\u200C]+\S+/gu;
const BALANCE_VALUE = /(?:مانده|موجودی)[^\d+\-−]{0,30}[+\-−]?\d[\d,٬،]*[+\-−]?/gu;

const GROUPED_AMOUNT = String.raw`\d{1,3}(?:[,٬،]\d{3})+`;
/** Short digit runs are dates, times and card tails, never signed amounts. */
const SIGNED_AMOUNT = String.raw`(?:${GROUPED_AMOUNT}|\d{4,})`;
const MINUS_AMOUNT = [
  new RegExp(String.raw`(?<![\d\-/:*.])${SIGNED_AMOUNT}[ \t]*[-−](?![ \t]*[\d*])`, 'u'),
  new RegExp(String.raw`(?<![\d\p{L}\-/*.])[-−]${SIGNED_AMOUNT}(?![\d\-/:])`, 'u'),
];
const PLUS_AMOUNT = [
  new RegExp(String.raw`(?<![\d\-/:*.])${SIGNED_AMOUNT}[ \t]*\+(?![ \t]*\d)`, 'u'),
  new RegExp(String.raw`(?<![\d\p{L}])\+${GROUPED_AMOUNT}`, 'u'),
];

const DEFAULT_CREDIT_KEYWORDS = [
  'واریز',
  'انتقال به کارت',
  'بستانکار',
  'دریافت',
  'شارژ کیف پول',
  'انتقال شتابی به',
];

/** Ordered: the first matching kind wins. */
const CREDIT_KIND_PHRASES: ReadonlyArray<readonly [TransactionKind, RegExp]> = [
  ['wallet_topup', wholeWords('شارژ کیف پول')],
  ['interest', wholeWords('سود', 'سود سپرده')],
  ['payroll_or_loan', wholeWords('حقوق', 'یارانه', 'تسهیلات', 'وام')],
  ['merchant_settlement', wholeWords('تسویه', 'پذیرنده', 'پایانه فروش', 'کارت خوان')],
  ['cash_or_cheque', wholeWords('نقدی', 'چک')],
  ['interbank_transfer', wholeWords('پایا', 'ساتنا', 'پل')],
  ['card_transfer', wholeWords('کارت به کارت', 'شتاب', 'شتابی', 'انتقال به کارت', 'به کارت')],
  ['account_transfer', wholeWords('حساب به حساب', 'انتقال داخلی')],
];

function containsAny(haystack: string, keywords: readonly string[]): boolean {
  return keywords.some((keyword) => haystack.includes(keyword));
}

function compactKeywords(keywords: readonly string[]): string[] {
  return keywords.map((keyword) => compact(normalizeBankText(keyword)));
}

function detectUnsettled(body: string): TransactionClassification | null {
  const haystack = compact(body);
  if (containsAny(haystack, OTP_KEYWORDS) || OTP_CODE.test(body)) {
    return { kind: 'otp', reason: 'OTP_MESSAGE' };
  }
  if (containsAny(haystack, REVERSAL_KEYWORDS)) {
    return { kind: 'reversal', reason: 'REVERSAL_OR_FAILED_MESSAGE' };
  }
  if (containsAny(haystack, FAILED_KEYWORDS) || REJECTED_PHRASE.test(body)) {
    return { kind: 'failed', reason: 'REVERSAL_OR_FAILED_MESSAGE' };
  }
  if (containsAny(haystack, PENDING_KEYWORDS)) {
    return { kind: 'pending', reason: 'PENDING_OR_BLOCKED_MESSAGE' };
  }
  return null;
}

function matchesSigned(text: string, patterns: readonly RegExp[]): boolean {
  const withoutBalance = text.replace(BALANCE_VALUE, ' ');
  return patterns.some((pattern) => pattern.test(withoutBalance));
}

function isSourceOfIncomingMoney(bankText: string): boolean {
  return (
    compact(bankText.replace(OUTGOING_PURPOSE, ' ')).includes('واریز') ||
    OWN_DESTINATION.test(bankText)
  );
}

function isDebit(bankText: string, debitKeywords: readonly string[]): boolean {
  const text = bankText.replace(WITHDRAWABLE_BALANCE, ' ');
  const haystack = compact(text);
  const configured = compactKeywords(debitKeywords).filter(
    (keyword) => !SOURCE_DEBIT_KEYWORDS.includes(keyword),
  );
  if (containsAny(haystack, STRONG_DEBIT_KEYWORDS) || containsAny(haystack, configured)) return true;
  if (STRONG_DEBIT_PHRASES.test(text) || matchesSigned(text, MINUS_AMOUNT)) return true;
  return SOURCE_DEBIT_PHRASES.test(text) && !isSourceOfIncomingMoney(text);
}

function hasCreditEvidence(bankText: string, creditKeywords: readonly string[]): boolean {
  if (creditKeywords.length === 0) return true;
  if (containsAny(compact(bankText), compactKeywords(creditKeywords))) return true;
  return matchesSigned(bankText, PLUS_AMOUNT);
}

function creditKind(bankText: string): TransactionKind {
  const text = bankText.replace(BANK_HEADER, ' ');
  return CREDIT_KIND_PHRASES.find(([, phrase]) => phrase.test(text))?.[0] ?? 'deposit';
}

/**
 * True when the bank says money it had credited was taken back. A payer's note ("بابت مرجوعی"), a
 * refunded purchase, a transfer that never arrived and money coming back ("+") must not undo a paid order.
 */
export function isClawback(normalizedBody: string): boolean {
  const bankText = normalizedBody.replace(PAYER_TEXT, ' ');
  const haystack = compact(bankText);
  if (haystack.includes('خرید') || matchesSigned(bankText, PLUS_AMOUNT)) return false;
  const { kind } = detectUnsettled(bankText) ?? { kind: 'unknown' };
  return kind === 'reversal' || (kind === 'failed' && haystack.includes('واریز'));
}

/**
 * Decides what a bank message (already run through normalizeBankText) is about. A non-null reason
 * means it must not be treated as incoming money.
 */
export function classifyTransaction(
  normalizedBody: string,
  fields?: KeywordFields,
): TransactionClassification {
  const unsettled = detectUnsettled(normalizedBody);
  if (unsettled) return unsettled;

  const bankText = normalizedBody.replace(PAYER_TEXT, ' ');
  if (isDebit(bankText, fields?.debitKeywords ?? [])) {
    return { kind: 'debit', reason: 'DEBIT_OR_NON_CREDIT_MESSAGE' };
  }
  if (!hasCreditEvidence(bankText, fields?.creditKeywords ?? DEFAULT_CREDIT_KEYWORDS)) {
    return { kind: 'unknown', reason: 'MISSING_CREDIT_KEYWORD' };
  }
  return { kind: creditKind(bankText), reason: null };
}
