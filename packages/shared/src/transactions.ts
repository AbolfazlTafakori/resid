import { normalizeDigits } from './money.js';

/**
 * Single source of truth for how an inbound bank message is classified and whether money of that
 * kind may confirm an order without a human. The API decides with it; the panels render from it.
 */

export type TransactionDirection = 'credit' | 'debit' | 'none';

/**
 * - `auto`: an exact unique-amount match confirms the order immediately.
 * - `manual`: real incoming money, but not a normal customer payment; a human must link it.
 * - `never`: not settled incoming money; can never confirm an order automatically.
 */
export type ConfirmationPolicy = 'auto' | 'manual' | 'never';

export interface TransactionKindSpec {
  labelFa: string;
  descriptionFa: string;
  direction: TransactionDirection;
  policy: ConfirmationPolicy;
}

export const TRANSACTION_KIND_CODES = [
  'card_transfer',
  'account_transfer',
  'interbank_transfer',
  'deposit',
  'wallet_topup',
  'cash_or_cheque',
  'merchant_settlement',
  'interest',
  'payroll_or_loan',
  'debit',
  'failed',
  'pending',
  'reversal',
  'otp',
  'unknown',
] as const;

export type TransactionKind = (typeof TRANSACTION_KIND_CODES)[number];

export const TRANSACTION_KINDS: Readonly<Record<TransactionKind, TransactionKindSpec>> = {
  card_transfer: {
    labelFa: 'کارت به کارت',
    descriptionFa: 'انتقال شتابی به کارت مقصد',
    direction: 'credit',
    policy: 'auto',
  },
  account_transfer: {
    labelFa: 'حساب به حساب',
    descriptionFa: 'انتقال داخلی بین حساب‌های همان بانک',
    direction: 'credit',
    policy: 'auto',
  },
  interbank_transfer: {
    labelFa: 'پایا / ساتنا / پل',
    descriptionFa: 'حواله بین‌بانکی که روی حساب نشسته است',
    direction: 'credit',
    policy: 'auto',
  },
  deposit: {
    labelFa: 'واریز',
    descriptionFa: 'واریز قطعی که بانک نوع آن را اعلام نکرده است',
    direction: 'credit',
    policy: 'auto',
  },
  wallet_topup: {
    labelFa: 'شارژ کیف پول',
    descriptionFa: 'واریز قطعی به کیف پول متصل به پذیرنده',
    direction: 'credit',
    policy: 'auto',
  },
  cash_or_cheque: {
    labelFa: 'نقدی / چک',
    descriptionFa: 'واریز نقدی یا وصول چک',
    direction: 'credit',
    policy: 'manual',
  },
  merchant_settlement: {
    labelFa: 'تسویه پذیرندگی',
    descriptionFa: 'تسویه کارت‌خوان یا درگاه پرداخت',
    direction: 'credit',
    policy: 'manual',
  },
  interest: {
    labelFa: 'سود سپرده',
    descriptionFa: 'واریز سود بانکی',
    direction: 'credit',
    policy: 'manual',
  },
  payroll_or_loan: {
    labelFa: 'حقوق / یارانه / تسهیلات',
    descriptionFa: 'واریز حقوق، یارانه یا وام',
    direction: 'credit',
    policy: 'manual',
  },
  debit: {
    labelFa: 'برداشت',
    descriptionFa: 'برداشت، خرید، قبض یا انتقال از حساب',
    direction: 'debit',
    policy: 'never',
  },
  failed: {
    labelFa: 'ناموفق',
    descriptionFa: 'تراکنش ناموفق یا ردشده',
    direction: 'none',
    policy: 'never',
  },
  pending: {
    labelFa: 'در انتظار / مسدود',
    descriptionFa: 'مبلغ هنوز قطعی یا قابل برداشت نیست',
    direction: 'none',
    policy: 'never',
  },
  reversal: {
    labelFa: 'برگشت واریز',
    descriptionFa: 'واریز قبلی برگشت خورده یا ابطال شده است',
    direction: 'debit',
    policy: 'never',
  },
  otp: {
    labelFa: 'رمز یا کد تأیید',
    descriptionFa: 'پیامک رمز پویا یا کد ورود',
    direction: 'none',
    policy: 'never',
  },
  unknown: {
    labelFa: 'نامشخص',
    descriptionFa: 'نوع پیام تشخیص داده نشد',
    direction: 'none',
    policy: 'never',
  },
};

export interface FailureReasonSpec {
  labelFa: string;
  /** What the operator should do next. */
  hintFa: string;
}

export const FAILURE_REASONS = {
  NO_MATCHING_PENDING_ORDER: {
    labelFa: 'سفارش بازی با این مبلغ پیدا نشد',
    hintFa: 'اگر مشتری مبلغ را رند کرده است، سفارش را دستی انتخاب و تأیید کنید.',
  },
  MULTIPLE_MATCHING_ORDERS: {
    labelFa: 'چند سفارش باز با همین مبلغ وجود دارد',
    hintFa: 'سفارش درست را از روی کارت مقصد و زمان انتخاب کنید.',
  },
  ROUNDED_AMOUNT: {
    labelFa: 'مشتری مبلغ را بدون کد یکتا واریز کرده است',
    hintFa: 'سفارش پیشنهادی را بررسی و دستی تأیید کنید.',
  },
  LATE_PAYMENT: {
    labelFa: 'واریز پس از پایان مهلت سفارش',
    hintFa: 'پول رسیده است؛ سفارش منقضی را تأیید کنید یا وجه را برگردانید.',
  },
  ORDER_CANCELLED: {
    labelFa: 'سفارش این مبلغ پیش‌تر لغو شده است',
    hintFa: 'با مشتری هماهنگ کنید؛ احتمالاً وجه باید برگردد.',
  },
  POSSIBLE_DOUBLE_PAYMENT: {
    labelFa: 'احتمال پرداخت دوباره همین سفارش',
    hintFa: 'سفارش قبلاً پرداخت شده است؛ گردش حساب را بررسی کنید.',
  },
  DUPLICATE_NOTIFICATION: {
    labelFa: 'اعلام تکراری یک واریز تأییدشده',
    hintFa: 'نیاز به اقدام نیست؛ پیامک و اعلان مربوط به یک واریز هستند.',
  },
  UNTRUSTED_SENDER: {
    labelFa: 'فرستنده یک شماره شخصی است، نه بانک',
    hintFa: 'ممکن است پیامک جعلی باشد. فقط پس از دیدن گردش حساب تأیید کنید.',
  },
  UNKNOWN_ACCOUNT: {
    labelFa: 'واریز به حسابی است که در کارت‌ها ثبت نشده',
    hintFa: 'اگر این حساب مال شماست، شماره حساب را روی کارت آن در بخش کارت‌ها ثبت کنید.',
  },
  MANUAL_REVIEW_KIND: {
    labelFa: 'این نوع واریز نیاز به بررسی دستی دارد',
    hintFa: 'نوع تراکنش پرداخت معمول مشتری نیست.',
  },
  DEBIT_OR_NON_CREDIT_MESSAGE: {
    labelFa: 'پیام برداشت است، نه واریز',
    hintFa: 'نیاز به اقدام نیست.',
  },
  MISSING_CREDIT_KEYWORD: {
    labelFa: 'نشانه‌ای از واریز در متن نیست',
    hintFa: 'اگر پیام واقعاً واریز است، الگوی بانک را اصلاح کنید.',
  },
  OTP_MESSAGE: {
    labelFa: 'پیامک رمز یا کد تأیید',
    hintFa: 'نیاز به اقدام نیست.',
  },
  PENDING_OR_BLOCKED_MESSAGE: {
    labelFa: 'مبلغ هنوز قطعی نشده یا مسدود است',
    hintFa: 'تا رسیدن پیام واریز قطعی صبر کنید.',
  },
  REVERSAL_OR_FAILED_MESSAGE: {
    labelFa: 'تراکنش ناموفق یا برگشتی',
    hintFa: 'این پیام سفارشی را تأیید نمی‌کند.',
  },
  REVERSAL_NO_MATCHING_PAID_ORDER: {
    labelFa: 'برگشت واریز بدون سفارش متناظر',
    hintFa: 'گردش حساب را برای این مبلغ بررسی کنید.',
  },
  REVERSAL_ORDER_NOT_REVERSIBLE: {
    labelFa: 'سفارش این برگشت دیگر قابل تغییر نیست',
    hintFa: 'وضعیت سفارش را دستی بررسی کنید.',
  },
  AMBIGUOUS_AMOUNT_SPACING: {
    labelFa: 'فاصله‌گذاری مبلغ مبهم است',
    hintFa: 'مبلغ را از متن پیام بخوانید و دستی تأیید کنید.',
  },
  AMBIGUOUS_AMOUNT_UNIT: {
    labelFa: 'واحد مبلغ (ریال یا تومان) مشخص نیست',
    hintFa: 'مبلغ را از متن پیام بخوانید و دستی تأیید کنید.',
  },
  AMOUNT_LOOKS_LIKE_DATE: {
    labelFa: 'به‌جای مبلغ، تاریخ یا ساعت خوانده شد',
    hintFa: 'الگوی بانک را با این نمونه اصلاح کنید.',
  },
  AMOUNT_GROUP_EMPTY: {
    labelFa: 'مبلغ در متن پیدا نشد',
    hintFa: 'الگوی بانک را با این نمونه اصلاح کنید.',
  },
  AMOUNT_NOT_INTEGER: {
    labelFa: 'مبلغ خوانده‌شده عدد صحیح نیست',
    hintFa: 'الگوی بانک را با این نمونه اصلاح کنید.',
  },
  AMOUNT_NOT_POSITIVE: {
    labelFa: 'مبلغ خوانده‌شده صفر است',
    hintFa: 'الگوی بانک را با این نمونه اصلاح کنید.',
  },
  NO_PATTERN_MATCHED: {
    labelFa: 'قالب پیام برای هیچ بانکی شناخته نشد',
    hintFa: 'یک الگوی جدید با همین نمونه بسازید.',
  },
  REGEX_NO_MATCH: {
    labelFa: 'متن با الگو سازگار نیست',
    hintFa: 'الگو را با همین نمونه اصلاح کنید.',
  },
  REGEX_TIMEOUT: {
    labelFa: 'بررسی الگو بیش از حد طول کشید',
    hintFa: 'الگوی این بانک را ساده‌تر کنید.',
  },
  INVALID_REGEX: {
    labelFa: 'الگوی بانک نامعتبر است',
    hintFa: 'الگوی ذخیره‌شده را اصلاح کنید.',
  },
} as const satisfies Record<string, FailureReasonSpec>;

export type FailureReason = keyof typeof FAILURE_REASONS;

export function findFailureReason(code: string | null | undefined): FailureReasonSpec | null {
  if (!code || !Object.hasOwn(FAILURE_REASONS, code)) return null;
  return FAILURE_REASONS[code as FailureReason];
}

export function findTransactionKind(code: string | null | undefined): TransactionKindSpec | null {
  if (!code || !Object.hasOwn(TRANSACTION_KINDS, code)) return null;
  return TRANSACTION_KINDS[code as TransactionKind];
}

/**
 * True for ordinary Iranian mobile numbers (09xxxxxxxxx in any prefix form). Banks send from
 * alphanumeric names or short/bulk lines, so a mobile number claiming to be a bank is a spoof risk.
 * The `(?!8)` keeps bulk lines written without a plus (`9830009417`) from looking like a mobile.
 */
export function isPersonalMobileSender(sender: string): boolean {
  const compact = normalizeDigits(sender).replace(/[\s\-_.()\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '');
  return /^(?:\+98|0098|98|0)?9(?!8)\d{9}$/.test(compact);
}
