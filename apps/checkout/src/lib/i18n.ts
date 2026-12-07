export type CheckoutLocale = 'fa' | 'en';

export interface CheckoutStrings {
  trustBadge: string;
  tomanUnit: string;
  rialUnit: string;
  uniqueCodeLabel: string;
  destCardLabel: string;
  holderLabel: string;
  copyCard: string;
  copiedCard: string;
  copyAmount: string;
  copiedAmount: string;
  qrButton: string;
  openBank: string;
  countdownLabel: string;
  expiredInline: string;
  paidButton: string;
  checkingPayment: string;
  stillWaiting: string;
  paidTitle: string;
  paidSubtitle: string;
  paidReviewTitle: string;
  paidReviewSubtitle: string;
  supportWebsite: string;
  expiredTitle: string;
  expiredSubtitle: string;
  cancelledTitle: string;
  cancelledSubtitle: string;
  notFoundTitle: string;
  notFoundSubtitle: string;
  orderRefLabel: string;
  paidAtLabel: string;
  amountLabel: string;
  instructionsSummary: string;
  steps: [string, string, string];
  noscriptHint: string;
  supportPrefix: string;
  supportTelegram: string;
  supportPhone: string;
  poweredBy: string;
  backToMerchant: string;
  qrModalTitle: string;
  qrModalHint: string;
  close: string;
  bankSheetTitle: string;
  bankSheetLaunchAndroid: string;
  bankSheetLaunchIos: string;
  bankSheetLaunchWeb: string;
  bankSheetFallbackSteps: [string, string, string];
  maskedCardHint: string;
  langSwitchLabel: string;
}

const FA_STRINGS: CheckoutStrings = {
  trustBadge: 'تأیید خودکار واریز، بدون فیش',
  tomanUnit: 'تومان',
  rialUnit: 'ریال',
  uniqueCodeLabel: 'کد یکتا:',
  destCardLabel: 'شماره کارت مقصد',
  holderLabel: 'به نام:',
  copyCard: 'کپی شماره کارت',
  copiedCard: 'کپی شد',
  copyAmount: 'کپی مبلغ',
  copiedAmount: 'مبلغ کپی شد',
  qrButton: 'نسخه QR',
  openBank: 'باز کردن بانک',
  countdownLabel: 'مهلت پرداخت:',
  expiredInline: 'زمان این لینک به پایان رسیده است.',
  paidButton: 'پرداخت کردم؟ بررسی وضعیت',
  checkingPayment: 'در حال بررسی واریز با شبکه بانکی...',
  stillWaiting: 'هنوز پیامک واریز دریافت نشده؛ به محض واریز صفحه خودکار تایید می‌شود.',
  paidTitle: 'پرداخت با موفقیت تأیید شد',
  paidSubtitle: 'تراکنش شما به‌صورت خودکار شناسایی و ثبت گردید.',
  paidReviewTitle: 'پرداخت دریافت شد — در انتظار تأیید نهایی',
  paidReviewSubtitle:
    'مبلغ واریزی با موفقیت ثبت شد و به‌دلیل بالا بودن مبلغ، در حال بررسی نهایی توسط پذیرنده است.',
  supportWebsite: 'پشتیبانی وب‌سایت',
  expiredTitle: 'مهلت پرداخت به پایان رسید',
  expiredSubtitle: 'لطفاً به فروشگاه بازگردید و یک لینک پرداخت جدید ایجاد کنید.',
  cancelledTitle: 'لینک پرداخت لغو شد',
  cancelledSubtitle: 'این لینک پیش از تکمیل پرداخت لغو گردیده است.',
  notFoundTitle: 'لینک پرداخت معتبر نیست',
  notFoundSubtitle: 'ممکن است آدرس را اشتباه وارد کرده باشید یا لینک منقضی شده باشد.',
  orderRefLabel: 'شماره سفارش:',
  paidAtLabel: 'زمان تأیید:',
  amountLabel: 'مبلغ پرداختی:',
  instructionsSummary: 'راهنمای پرداخت سریع کارت‌به‌کارت (۳ مرحله)',
  steps: [
    'دکمه «کپی شماره کارت» را بزنید تا شماره کارت با ارقام انگلیسی کپی شود.',
    'همراه بانک خود را باز کرده و دقیقاً مبلغ ریالی/تومانی نمایش‌داده‌شده (همراه با کد یکتا) را انتقال دهید.',
    'چند ثانیه منتظر بمانید تا تأیید خودکار انجام شود یا دکمه «پرداخت کردم؟» را لمس کنید.',
  ],
  noscriptHint: 'جاوااسکریپت در مرورگر شما غیرفعال است؛ شماره کارت و مبلغ را به صورت دستی در همراه بانک وارد کنید.',
  supportPrefix: 'پشتیبانی پذیرنده:',
  supportTelegram: 'پشتیبانی تلگرام',
  supportPhone: 'تماس با پشتیبانی',
  poweredBy: 'قدرت‌گرفته از رسید',
  backToMerchant: 'بازگشت به پذیرنده',
  qrModalTitle: 'کد QR اطلاعات کارت‌به‌کارت',
  qrModalHint: 'شامل شماره کارت، مبلغ دقیق به ریال و شناسه سفارش',
  close: 'بستن',
  bankSheetTitle: 'باز کردن همراه بانک',
  bankSheetLaunchAndroid: 'اجرای اپلیکیشن بانک (اندروید)',
  bankSheetLaunchIos: 'باز کردن اپ بانکی (iOS)',
  bankSheetLaunchWeb: 'ورود به اینترنت‌بانک',
  bankSheetFallbackSteps: [
    'ابتدا شماره کارت و مبلغ دقیق را با دکمه‌های صفحه اصلی کپی کنید.',
    'در صورت باز نشدن مستقیم اپلیکیشن، همراه بانک خود را از صفحه اصلی گوشی باز کنید.',
    'مبلغ را دقیقاً تا آخرین ریال منتقل کنید تا تأیید خودکار فوراً انجام شود.',
  ],
  maskedCardHint: 'نمایش جزئی شماره کارت بنابر تنظیمات پذیرنده فعال است.',
  langSwitchLabel: 'EN',
};

const EN_STRINGS: CheckoutStrings = {
  trustBadge: 'Instant automatic card-to-card confirmation',
  tomanUnit: 'Toman',
  rialUnit: 'Rial',
  uniqueCodeLabel: 'Unique code:',
  destCardLabel: 'Destination card number',
  holderLabel: 'Account holder:',
  copyCard: 'Copy Card',
  copiedCard: 'Copied',
  copyAmount: 'Copy Amount',
  copiedAmount: 'Copied',
  qrButton: 'QR Code',
  openBank: 'Open Bank',
  countdownLabel: 'Expires in:',
  expiredInline: 'This payment link has expired.',
  paidButton: 'I Have Paid — Verify',
  checkingPayment: 'Checking incoming bank confirmation...',
  stillWaiting: 'No bank credit detected yet; waiting for automatic confirmation.',
  paidTitle: 'Payment Confirmed',
  paidSubtitle: 'Your card-to-card transfer has been automatically verified.',
  paidReviewTitle: 'Transfer Received — Pending Merchant Review',
  paidReviewSubtitle:
    'Your transfer was detected and is awaiting final verification from the merchant.',
  supportWebsite: 'Support Desk',
  expiredTitle: 'Payment Link Expired',
  expiredSubtitle: 'Please return to the merchant to request a fresh payment link.',
  cancelledTitle: 'Payment Link Cancelled',
  cancelledSubtitle: 'This payment link was cancelled prior to settlement.',
  notFoundTitle: 'Invalid Payment Link',
  notFoundSubtitle: 'The payment link does not exist or could not be found.',
  orderRefLabel: 'Order Ref:',
  paidAtLabel: 'Confirmed At:',
  amountLabel: 'Total Paid:',
  instructionsSummary: 'How to pay via card-to-card (3 quick steps)',
  steps: [
    'Tap Copy Card to place the 16-digit Latin card number on your clipboard.',
    'Open your Iranian bank app and transfer the exact Rial total including the unique code.',
    'Return here or tap I Have Paid — confirmation triggers within seconds automatically.',
  ],
  noscriptHint: 'JavaScript is disabled. Copy the Latin card number and exact amount above manually.',
  supportPrefix: 'Merchant Support:',
  supportTelegram: 'Telegram Support',
  supportPhone: 'Call Support',
  poweredBy: 'Powered by Resid',
  backToMerchant: 'Return to Merchant',
  qrModalTitle: 'Card-to-Card Payment QR',
  qrModalHint: 'Contains destination card, exact Rial amount, and order reference',
  close: 'Close',
  bankSheetTitle: 'Open Banking App',
  bankSheetLaunchAndroid: 'Launch Bank App (Android)',
  bankSheetLaunchIos: 'Open Bank App (iOS)',
  bankSheetLaunchWeb: 'Open Web Banking',
  bankSheetFallbackSteps: [
    'Copy both the card number and exact Rial amount from the checkout card.',
    'If direct launch is unavailable on this device, open your bank app from your home screen.',
    'Transfer the exact odd amount so automatic matching settles your order instantly.',
  ],
  maskedCardHint: 'Partial card masking enabled per merchant settings.',
  langSwitchLabel: 'فا',
};

export function resolveLocale(langParam: string | string[] | undefined): CheckoutLocale {
  const val = Array.isArray(langParam) ? langParam[0] : langParam;
  return val?.toLowerCase() === 'en' ? 'en' : 'fa';
}

export function getCheckoutStrings(locale: CheckoutLocale): CheckoutStrings {
  return locale === 'en' ? EN_STRINGS : FA_STRINGS;
}
