import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import {
  type ConfirmationPolicy,
  findFailureReason,
  isPersonalMobileSender,
  rialToTomanDisplay,
} from '@resid/shared';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function toLatinDigits(input: string | number): string {
  return String(input)
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
}

export function toPersianDigits(input: string | number): string {
  return toLatinDigits(input);
}

export function normalizeInputDigits(input: string): string {
  return toLatinDigits(input).replace(/[٬,]/g, '');
}

export function formatNumberFa(num: number | string): string {
  const n = typeof num === 'number' ? num : Number(normalizeInputDigits(num));
  if (!Number.isFinite(n)) return toLatinDigits(num);
  return toLatinDigits(n.toLocaleString('en-US'));
}

export function formatToman(rial: number): string {
  const { tomanWhole, remainderRial } = rialToTomanDisplay(rial);
  const formatted = Number(tomanWhole).toLocaleString('en-US');
  return remainderRial === 0
    ? `${formatted} تومان`
    : `${formatted} تومان (+${remainderRial.toLocaleString('en-US')} ریال)`;
}

export function formatTomanParts(rial: number): {
  tomanNumber: string;
  remainderText: string | null;
} {
  const { tomanWhole, remainderRial } = rialToTomanDisplay(rial);
  return {
    tomanNumber: Number(tomanWhole).toLocaleString('en-US'),
    remainderText:
      remainderRial === 0 ? null : `+${remainderRial.toLocaleString('en-US')} ریال`,
  };
}

export function formatRial(rial: number): string {
  return `${rial.toLocaleString('en-US')} ریال`;
}

const PERSIAN_DT_FORMATTER = new Intl.DateTimeFormat('fa-IR-u-ca-persian-nu-latn', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Tehran',
});

const PERSIAN_SHORT_FORMATTER = new Intl.DateTimeFormat('fa-IR-u-ca-persian-nu-latn', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  timeZone: 'Asia/Tehran',
});

const PERSIAN_RTF = new Intl.RelativeTimeFormat('fa', { numeric: 'auto' });

export function formatJalaliDateTime(isoUtc: string | null | undefined): string {
  if (!isoUtc) return '—';
  const d = new Date(isoUtc);
  if (Number.isNaN(d.getTime())) return '—';
  return toLatinDigits(PERSIAN_DT_FORMATTER.format(d));
}

export function formatJalaliShortDate(isoOrDate: string | Date | null | undefined): string {
  if (!isoOrDate) return '—';
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(d.getTime())) return '—';
  return toLatinDigits(PERSIAN_SHORT_FORMATTER.format(d));
}

export function formatRelativeTimeFa(isoUtc: string | null | undefined): string {
  if (!isoUtc) return 'هرگز';
  const d = new Date(isoUtc);
  if (Number.isNaN(d.getTime())) return '—';
  const diffSec = Math.round((d.getTime() - Date.now()) / 1000);
  const absSec = Math.abs(diffSec);

  if (absSec < 45) return 'چند لحظه پیش';
  if (absSec < 3600) return toLatinDigits(PERSIAN_RTF.format(Math.round(diffSec / 60), 'minute'));
  if (absSec < 86400) return toLatinDigits(PERSIAN_RTF.format(Math.round(diffSec / 3600), 'hour'));
  return toLatinDigits(PERSIAN_RTF.format(Math.round(diffSec / 86400), 'day'));
}

// Pure Jalali (Jalaali) <-> Gregorian helpers (no external dependency)
export function gregorianToJalali(gyInput: number, gmInput: number, gdInput: number): [number, number, number] {
  const gdm = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
  const gy2 = gmInput > 2 ? gyInput + 1 : gyInput;
  let days =
    355666 +
    365 * gyInput +
    Math.floor((gy2 + 3) / 4) -
    Math.floor((gy2 + 99) / 100) +
    Math.floor((gy2 + 399) / 400) +
    gdInput +
    (gdm[gmInput - 1] ?? 0);
  let jy = -1595 + 33 * Math.floor(days / 12053);
  days %= 12053;
  jy += 4 * Math.floor(days / 1461);
  days %= 1461;
  if (days > 365) {
    jy += Math.floor((days - 1) / 365);
    days = (days - 1) % 365;
  }
  const jm = days < 186 ? 1 + Math.floor(days / 31) : 7 + Math.floor((days - 186) / 30);
  const jd = 1 + (days < 186 ? days % 31 : (days - 186) % 30);
  return [jy, jm, jd];
}

export function jalaliToGregorian(jyInput: number, jmInput: number, jdInput: number): [number, number, number] {
  const jy = jyInput + 1595;
  let days =
    -355668 +
    365 * jy +
    Math.floor(jy / 33) * 8 +
    Math.floor(((jy % 33) + 3) / 4) +
    jdInput +
    (jmInput < 7 ? (jmInput - 1) * 31 : (jmInput - 7) * 30 + 186);
  let gy = 400 * Math.floor(days / 146097);
  days %= 146097;
  if (days > 36524) {
    days--;
    gy += 100 * Math.floor(days / 36524);
    days %= 36524;
    if (days >= 365) days++;
  }
  gy += 4 * Math.floor(days / 1461);
  days %= 1461;
  if (days > 365) {
    gy += Math.floor((days - 1) / 365);
    days = (days - 1) % 365;
  }
  let gd = days + 1;
  const salA = [0, 31, (gy % 4 === 0 && gy % 100 !== 0) || gy % 400 === 0 ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  let gm = 0;
  for (gm = 1; gm <= 12 && gd > (salA[gm] ?? 0); gm++) {
    gd -= salA[gm] ?? 0;
  }
  return [gy, gm, gd];
}

export function jalaliStringToUtcRange(
  jalaliStr: string,
  boundary: 'start' | 'end',
): string | undefined {
  const normalized = normalizeInputDigits(jalaliStr).trim();
  const match = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(normalized);
  if (!match) return undefined;
  const jy = Number(match[1]);
  const jm = Number(match[2]);
  const jd = Number(match[3]);
  if (jy < 1300 || jy > 1500 || jm < 1 || jm > 12 || jd < 1 || jd > 31) return undefined;
  const [gy, gm, gd] = jalaliToGregorian(jy, jm, jd);
  const [roundY, roundM, roundD] = gregorianToJalali(gy, gm, gd);
  if (roundY !== jy || roundM !== jm || roundD !== jd) return undefined;
  const pad = (n: number) => String(n).padStart(2, '0');
  const isoLocal =
    boundary === 'start'
      ? `${gy}-${pad(gm)}-${pad(gd)}T00:00:00.000+03:30`
      : `${gy}-${pad(gm)}-${pad(gd)}T23:59:59.999+03:30`;
  const parsed = new Date(isoLocal);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed.toISOString();
}

export function getTodayJalaliStr(): string {
  const tehran = new Date(Date.now() + 3.5 * 3600 * 1000);
  const [jy, jm, jd] = gregorianToJalali(
    tehran.getUTCFullYear(),
    tehran.getUTCMonth() + 1,
    tehran.getUTCDate(),
  );
  return `${jy}/${String(jm).padStart(2, '0')}/${String(jd).padStart(2, '0')}`;
}

export function getOffsetJalaliStr(daysAgo: number): string {
  const target = new Date(Date.now() + 3.5 * 3600 * 1000 - daysAgo * 86400 * 1000);
  const [jy, jm, jd] = gregorianToJalali(
    target.getUTCFullYear(),
    target.getUTCMonth() + 1,
    target.getUTCDate(),
  );
  return `${jy}/${String(jm).padStart(2, '0')}/${String(jd).padStart(2, '0')}`;
}

export const JALALI_MONTH_NAMES = [
  'فروردین',
  'اردیبهشت',
  'خرداد',
  'تیر',
  'مرداد',
  'شهریور',
  'مهر',
  'آبان',
  'آذر',
  'دی',
  'بهمن',
  'اسفند',
];

export const ORDER_STATUS_FA: Record<string, string> = {
  pending: 'در انتظار پرداخت',
  paid: 'پرداخت‌شده',
  paid_review: 'نیازمند بررسی دستی',
  cooling: 'دوره انتظار (کول‌داون)',
  expired: 'منقضی‌شده',
  cancelled: 'لغوشده',
  reversed: 'برگشت‌خورده',
};

export const INBOUND_STATUS_FA: Record<string, string> = {
  new: 'جدید',
  matched: 'تطبیق‌یافته',
  unmatched: 'تطبیق‌نشده',
  ignored: 'نادیده‌گرفته‌شده',
  invalid: 'نامعتبر',
  reversed: 'برگشت واریز',
};

export const DEVICE_HEALTH_FA: Record<string, string> = {
  online: 'آنلاین',
  stale: 'تاخیر ارتباط',
  offline: 'آفلاین',
  pending: 'در انتظار جفت‌سازی',
  disabled: 'غیرفعال',
};

export const WEBHOOK_STATUS_FA: Record<string, string> = {
  pending: 'در صف ارسال',
  sent: 'ارسال موفق',
  failed: 'ناموفق',
};

export const BANK_LABELS_FA: Record<string, string> = {
  melli: 'بانک ملی',
  mellat: 'بانک ملت',
  tejarat: 'بانک تجارت',
  saman: 'بانک سامان',
  pasargad: 'بانک پاسارگاد',
  shahr: 'بانک شهر',
  sepah: 'بانک سپه',
  ayandeh: 'بانک آینده',
  sina: 'بانک سینا',
  resalat: 'بانک قرض‌الحسنه رسالت',
  enbank: 'بانک اقتصاد نوین',
  karafarin: 'بانک کارآفرین',
  maskan: 'بانک مسکن',
  kosar: 'بانک سپه (کوثر سابق)',
  iranzamin: 'بانک ایران‌زمین',
  gardeshgari: 'بانک گردشگری',
  melal: 'موسسه اعتباری ملل',
  khavarmianeh: 'بانک خاورمیانه',
  blubank: 'بلوبانک (سامان)',
  blu: 'بلوبانک',
  digipay: 'دیجی‌پی (کیف‌پول)',
  saderat: 'بانک صادرات',
  parsian: 'بانک پارسیان',
  keshavarzi: 'بانک کشاورزی',
};

export function formatFailureReasonFa(reason: string | null | undefined): string {
  if (!reason) return '—';
  const known = findFailureReason(reason);
  if (known) return known.labelFa;
  // Older ignored messages hold the operator's note here instead of a code.
  return /^[A-Z0-9_]+$/.test(reason) ? `نامشخص (${reason})` : reason;
}

export function formatFailureHintFa(reason: string | null | undefined): string | null {
  return findFailureReason(reason)?.hintFa ?? null;
}

export function isSpoofRiskReason(reason: string | null | undefined): boolean {
  return reason === 'UNTRUSTED_SENDER';
}

/** A personal number is risky even when its message was rejected for some other reason. */
export function confirmRiskReason(
  message: { sender: string; failure_reason: string | null } | null | undefined,
): string | null {
  if (!message) return null;
  return isPersonalMobileSender(message.sender) ? 'UNTRUSTED_SENDER' : message.failure_reason;
}

export function buildConfirmDescriptionFa(
  question: string,
  reason: string | null | undefined,
): string {
  if (!isSpoofRiskReason(reason)) return question;
  return `هشدار: فرستنده این پیام یک شماره شخصی است، نه بانک، و ممکن است پیامک جعلی باشد. تا واریز را در گردش حساب ندیده‌اید تأیید نکنید. ${question}`;
}

export const TRANSACTION_POLICY_FA: Record<ConfirmationPolicy, string> = {
  auto: 'تأیید خودکار',
  manual: 'بررسی دستی',
  never: 'تأیید نمی‌شود',
};

export const TRANSACTION_POLICY_BADGE: Record<
  ConfirmationPolicy,
  'success' | 'warning' | 'secondary'
> = {
  auto: 'success',
  manual: 'warning',
  never: 'secondary',
};

const CONFIRMABLE_ORDER_STATUSES = new Set(['pending', 'cooling', 'expired']);

/** Without a status the API only suggests open orders, so the candidate stays confirmable. */
export function isConfirmableOrderStatus(status: string | undefined): boolean {
  return status === undefined || CONFIRMABLE_ORDER_STATUSES.has(status);
}

/** Preselects only the single exact match; any doubt is left for the operator to decide. */
export function preselectedOrderId(
  candidates:
    | ReadonlyArray<{ id: string; status?: string; amount_diff_rial?: number | null }>
    | undefined,
): string {
  const exact =
    candidates?.filter((c) => isConfirmableOrderStatus(c.status) && !c.amount_diff_rial) ?? [];
  return exact.length === 1 && exact[0] ? exact[0].id : '';
}

export function formatAmountDiffFa(diffRial: number | null | undefined): string | null {
  if (!diffRial) return null;
  const sign = diffRial > 0 ? '+' : '-';
  return `اختلاف: ${sign}${formatRial(Math.abs(diffRial))}`;
}
