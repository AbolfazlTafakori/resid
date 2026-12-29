export const ERROR_CODES = {
  AMOUNT_RANGE_EXHAUSTED: 'AMOUNT_RANGE_EXHAUSTED',
  DUPLICATE_ORDER_REF: 'DUPLICATE_ORDER_REF',
  ORDER_NOT_FOUND: 'ORDER_NOT_FOUND',
  ORDER_NOT_PENDING: 'ORDER_NOT_PENDING',
  PAYMENT_LINK_NOT_FOUND: 'PAYMENT_LINK_NOT_FOUND',
  PAYMENT_LINK_NOT_PENDING: 'PAYMENT_LINK_NOT_PENDING',
  SIMULATE_PAYMENT_DISABLED: 'SIMULATE_PAYMENT_DISABLED',
  DEVICE_NOT_PAIRED: 'DEVICE_NOT_PAIRED',
  PAIRING_CODE_EXPIRED: 'PAIRING_CODE_EXPIRED',
  PAIRING_CODE_UNKNOWN: 'PAIRING_CODE_UNKNOWN',
  DEVICE_DISABLED: 'DEVICE_DISABLED',
  PAIRING_LOCKED: 'PAIRING_LOCKED',
  INVALID_DEV_OVERRIDE_CODE: 'INVALID_DEV_OVERRIDE_CODE',
  RATE_LIMITED: 'RATE_LIMITED',
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  UNAUTHORIZED: 'UNAUTHORIZED',
  FORBIDDEN: 'FORBIDDEN',
  PASSWORD_CHANGE_REQUIRED: 'PASSWORD_CHANGE_REQUIRED',
  TOTP_ENROLLMENT_REQUIRED: 'TOTP_ENROLLMENT_REQUIRED',
  NOT_FOUND: 'NOT_FOUND',
  CONFLICT: 'CONFLICT',
  ACCOUNT_IN_OTHER_SHOP: 'ACCOUNT_IN_OTHER_SHOP',
} as const;

export type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES];

export interface ProblemDetails {
  type: string;
  title: string;
  status: number;
  detail: string;
  instance: string;
  code: ErrorCode;
  requestId?: string;
  errors?: Array<{ path: string; message: string }>;
}

export const ORDER_TTL_MINUTES = 15;
export const ORDER_COOLDOWN_MINUTES = 45;
export const MAX_ORDER_AMOUNT_RIAL = 2_000_000_000;
export const MAX_BANK_PATTERN_REGEX_LENGTH = 1000;
export const MAX_SMS_PARSE_LENGTH = 2000;
export const INBOUND_MATCH_LOOKBACK_MINUTES = 5;
/** Two reports of one deposit (bank SMS + bank app notification) arrive within this window. */
export const DUPLICATE_DEPOSIT_WINDOW_MINUTES = 15;
export const HMAC_MAX_SKEW_SECONDS = 300;
export const DEFAULT_RATE_LIMIT_PER_MIN = 60;
export const PAIRING_CODE_LENGTH = 8;
export const PAIRING_CODE_TTL_MINUTES = 10;
export const PAIRING_RATE_LIMIT_PER_MIN = 5;
export const PAIRING_LOCKOUT_FAILURES_PER_HOUR = 20;
export const DEVICE_HEALTH_STALE_SECONDS = 120;
export const DEVICE_HEALTH_OFFLINE_SECONDS = 300;
export const PAYMENT_LINK_DEFAULT_TTL_SECONDS = 900;
export const PAYMENT_LINK_MIN_TTL_SECONDS = 60;
export const PAYMENT_LINK_MAX_TTL_SECONDS = 3600;
export const PUBLIC_LINK_RATE_LIMIT_PER_MIN = 30;
export const PUBLIC_LINK_POLL_RATE_LIMIT_PER_MIN = 60;
export const PUBLIC_LINK_CANCEL_RATE_LIMIT_PER_MIN = 10;
export const PUBLIC_LINK_POLL_MAX_WAIT_MS = 25_000;
export const WEBHOOK_OUTBOX_MAX_ATTEMPTS = 6;
export const WEBHOOK_OUTBOX_RETRY_DELAYS_MS = [
  60_000,
  300_000,
  1_800_000,
  7_200_000,
  43_200_000,
  86_400_000,
] as const;

export const PAYMENT_LINK_EVENTS = [
  'order.paid',
  'payment_link.created',
  'payment_link.viewed',
  'payment_link.paid',
  'payment_link.paid_review',
  'payment_link.expired',
  'payment_link.cancelled',
  'payment_link.unmatched',
  'payment_link.manual_confirmed',
  'payment_link.reversed',
  'webhook.test',
] as const;

export type PaymentLinkEventType = (typeof PAYMENT_LINK_EVENTS)[number];
export type PaymentLinkStatus =
  | 'pending'
  | 'paid'
  | 'paid_review'
  | 'expired'
  | 'cancelled'
  | 'reversed';

export const USER_ROLES = ['owner', 'merchant'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const API_KEY_SCOPES = [
  'orders:read',
  'orders:write',
  'payment_links:write',
  'webhooks:manage',
] as const;
export type ApiKeyScope = (typeof API_KEY_SCOPES)[number];

export const BRAND_RADIUS_VALUES = ['sm', 'md', 'lg', 'full'] as const;
export type BrandRadius = (typeof BRAND_RADIUS_VALUES)[number];

export const BRAND_LOGO_POSITIONS = ['top', 'center', 'inline'] as const;
export type BrandLogoPosition = (typeof BRAND_LOGO_POSITIONS)[number];

export const MAX_BRAND_LOGO_BYTES = 512_000;

export const SENDER_PROPOSAL_STATUSES = ['pending', 'approved', 'rejected'] as const;
export type SenderProposalStatus = (typeof SENDER_PROPOSAL_STATUSES)[number];

export interface DefaultBankPackageSpec {
  bankCode: string;
  packageName: string;
  appNameFa: string;
  verified: boolean;
}

export const DEFAULT_BANK_APP_PACKAGES: readonly DefaultBankPackageSpec[] = [
  { bankCode: 'melli', packageName: 'ir.bmi.bam.nativeweb', appNameFa: 'بام بانک ملی', verified: true },
  { bankCode: 'melli', packageName: 'com.pmb.mobile', appNameFa: 'همراه بانک ملی (قدیم)', verified: false },
  { bankCode: 'mellat', packageName: 'ir.mellat.mobile', appNameFa: 'همراه بانک ملت', verified: false },
  { bankCode: 'saman', packageName: 'com.samanpr.blu', appNameFa: 'بلوبانک سامان', verified: true },
  { bankCode: 'saman', packageName: 'com.saman.mobilebank', appNameFa: 'موبایلت / همراه بانک سامان', verified: false },
  { bankCode: 'digipay', packageName: 'com.mydigipay.app.android', appNameFa: 'دیجی‌پی', verified: true },
  { bankCode: 'tejarat', packageName: 'ir.tejaratbank.mobilebank', appNameFa: 'همراه بانک تجارت', verified: false },
  { bankCode: 'tejarat', packageName: 'com.tejaratbank.bajet', appNameFa: 'باجت تجارت', verified: false },
  { bankCode: 'pasargad', packageName: 'com.bpi.mobilebank', appNameFa: 'همراه بانک پاسارگاد', verified: false },
  { bankCode: 'pasargad', packageName: 'ir.pasargad.wepod', appNameFa: 'ویپاد پاسارگاد', verified: false },
  { bankCode: 'sepah', packageName: 'com.tosan.dara.sepah', appNameFa: 'همراه بانک سپه', verified: true },
  { bankCode: 'shahr', packageName: 'com.citydi.hplus', appNameFa: 'همراه شهر پلاس', verified: true },
  { bankCode: 'sina', packageName: 'com.tosan.dara.sina', appNameFa: 'همراه بانک سینا', verified: true },
  { bankCode: 'resalat', packageName: 'mob.banking.android.resalat', appNameFa: 'همراه بانک رسالت', verified: true },
  { bankCode: 'enbank', packageName: 'com.farazpardazan.enbank', appNameFa: 'همراه نوین (اقتصاد نوین)', verified: true },
  { bankCode: 'karafarin', packageName: 'ir.karafarinbank.digital.mb', appNameFa: 'های‌بانک کارآفرین', verified: true },
  { bankCode: 'gardeshgari', packageName: 'mob.banking.android.gardesh', appNameFa: 'موبایل بانک گردشگری', verified: true },
  { bankCode: 'gardeshgari', packageName: 'com.gardeshpay.app', appNameFa: 'توبانک گردشگری', verified: true },
  { bankCode: 'ayandeh', packageName: 'ir.ayandehbank.kilid', appNameFa: 'کیلید (بانک آینده)', verified: false },
  { bankCode: 'parsian', packageName: 'com.parsian.mobilebank', appNameFa: 'همراه بانک پارسیان', verified: false },
  { bankCode: 'kosar', packageName: 'ir.kosar.mobile', appNameFa: 'همراه بانک کوثر (ادغام سپه)', verified: false },
  { bankCode: 'iranzamin', packageName: 'ir.izbank.mobile', appNameFa: 'همراه بانک ایران‌زمین', verified: false },
  { bankCode: 'melal', packageName: 'ir.melalbank.mobile', appNameFa: 'همراه بانک ملل', verified: false },
  { bankCode: 'khavarmianeh', packageName: 'ir.middleeastbank.mobile', appNameFa: 'همراه بانک خاورمیانه', verified: false },
] as const;

export const DEFAULT_ALLOWED_NOTIFICATION_PACKAGES = DEFAULT_BANK_APP_PACKAGES.map(
  (p) => p.packageName,
);

export type MerchantRole = 'owner' | 'admin' | 'support';
export type OrderStatus =
  | 'pending'
  | 'paid'
  | 'paid_review'
  | 'expired'
  | 'cooling'
  | 'cancelled'
  | 'reversed';
export type InboundSource = 'sms' | 'notification';
export type InboundMatchStatus =
  | 'new'
  | 'matched'
  | 'unmatched'
  | 'ignored'
  | 'invalid'
  | 'reversed';
export type DeviceStatus = 'pending' | 'active' | 'disabled';
export type WebhookDeliveryStatus = 'pending' | 'sent' | 'failed';
export type MerchantStatus = 'active' | 'suspended';
export type UserStatus = 'active' | 'disabled';
export type CardStatus = 'active' | 'inactive';
export type AlertRule =
  | 'device_offline'
  | 'unmatched_waiting'
  | 'payment_reversed'
  | 'webhook_failing'
  | 'match_rate_low'
  | 'daily_summary';
export type AlertSeverity = 'info' | 'warning' | 'critical';
