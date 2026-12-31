export type CheckoutLocale = 'fa' | 'en';

export interface CheckoutStrings {
  trustBadge: string;
  rialUnit: string;
  uniqueCodeLabel: string;
  destCardLabel: string;
  holderLabel: string;
  copyCard: string;
  copiedCard: string;
  copyAmount: string;
  copiedAmount: string;
  payableLabel: string;
  orderAmountLabel: string;
  exactAmountTitle: string;
  exactAmountReason: string;
  unitTip: string;
  wrongAmountWarning: string;
  previewNotice: string;
  qrButton: string;
  openBank: string;
  countdownLabel: string;
  expiredInline: string;
  paidButton: string;
  checkingPayment: string;
  stillWaiting: string;
  checkFailed: string;
  loadFailedTitle: string;
  loadFailedHint: string;
  retry: string;
  paidTitle: string;
  paidSubtitle: string;
  paidReviewTitle: string;
  paidReviewSubtitle: string;
  supportWebsite: string;
  expiredTitle: string;
  expiredSubtitle: string;
  cancelledTitle: string;
  cancelledSubtitle: string;
  expiredPaidNotice: string;
  cancelledPaidNotice: string;
  finalCheckTitle: string;
  finalCheckSubtitle: string;
  reversedTitle: string;
  reversedSubtitle: string;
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
  cancelPrompt: string;
  cancelAndReturn: string;
  cancelDialogTitle: string;
  cancelDialogBody: string;
  cancelFailed: string;
  cancelPayment: string;
  continuePayment: string;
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
  rialUnit: 'ریال',
  uniqueCodeLabel: 'کد یکتا',
  destCardLabel: 'شماره کارت مقصد',
  holderLabel: 'صاحب کارت',
  copyCard: 'کپی شماره کارت',
  copiedCard: 'کپی شد',
  copyAmount: 'کپی مبلغ',
  copiedAmount: 'کپی شد',
  payableLabel: 'مبلغ قابل پرداخت',
  orderAmountLabel: 'مبلغ سفارش',
  exactAmountTitle: 'با همین مبلغ، پرداختتان خودکار تأیید می‌شود',
  exactAmountReason:
    'رقم‌های رنگی فقط مخصوص سفارش شماست. مبلغ را بدون رند کردن بزنید تا نیازی به ارسال رسید نباشد.',
  unitTip: 'این مبلغ به ریال است. اگر برنامه بانکتان تومان می‌گیرد، یک صفر از آخر آن کم کنید.',
  wrongAmountWarning: 'مبلغ متفاوت به سفارش شما وصل نمی‌شود و قابل پیگیری نیست.',
  previewNotice: 'پیش‌نمایش است؛ این صفحه پرداخت یا رسید واقعی نیست.',
  qrButton: 'نسخه QR',
  openBank: 'باز کردن بانک',
  countdownLabel: 'مهلت پرداخت:',
  expiredInline: 'زمان این لینک به پایان رسیده است.',
  paidButton: 'پرداخت کردم؟ بررسی وضعیت',
  checkingPayment: 'در حال بررسی رسیدن پیام واریز...',
  stillWaiting:
    'هنوز پیام واریز بانک نرسیده است. مبلغ دقیق و کارت مقصد را بررسی کنید و چند دقیقه صبر کنید؛ با رسیدن پیام، صفحه خودکار تأیید می‌شود.',
  checkFailed: 'بررسی انجام نشد. اینترنت را بررسی کنید و کمی بعد دوباره بزنید؛ اگر واریز کرده‌اید، دوباره واریز نکنید.',
  loadFailedTitle: 'صفحه پرداخت باز نشد',
  loadFailedHint: 'مشکل موقتی است. چند ثانیه صبر کنید و دوباره تلاش کنید؛ اگر واریز کرده‌اید، دوباره واریز نکنید.',
  retry: 'تلاش دوباره',
  paidTitle: 'پرداخت با موفقیت تأیید شد',
  paidSubtitle: 'تراکنش شما به‌صورت خودکار شناسایی و ثبت گردید.',
  paidReviewTitle: 'پرداخت دریافت شد، در انتظار تأیید نهایی',
  paidReviewSubtitle:
    'واریز شما دریافت شد و منتظر تأیید نهایی پذیرنده است. نیازی به پرداخت دوباره نیست.',
  supportWebsite: 'پشتیبانی وب‌سایت',
  expiredTitle: 'مهلت پرداخت به پایان رسید',
  expiredSubtitle: 'اگر هنوز واریز نکرده‌اید، به فروشگاه برگردید و لینک پرداخت جدید بسازید.',
  cancelledTitle: 'لینک پرداخت لغو شد',
  cancelledSubtitle: 'این لینک لغو شده است؛ مبلغی واریز نکنید.',
  expiredPaidNotice:
    'اگر مبلغ را واریز کرده‌اید، دوباره پرداخت نکنید. واریز شما هنوز بررسی می‌شود؛ رسید بانکی را نگه دارید و با شماره سفارش به پشتیبانی پیام دهید.',
  cancelledPaidNotice:
    'اگر پیش از لغو واریز کرده‌اید، دوباره پرداخت نکنید. رسید بانکی را نگه دارید و با شماره سفارش به پشتیبانی پیام دهید.',
  finalCheckTitle: 'در حال بررسی نهایی واریز',
  finalCheckSubtitle:
    'مهلت پرداخت تمام شده است. اگر واریز کرده‌اید، این صفحه را باز نگه دارید و دوباره پرداخت نکنید. اگر هنوز واریز نکرده‌اید، الان واریز نکنید.',
  reversedTitle: 'واریز از طرف بانک برگشت خورد',
  reversedSubtitle: 'در این صفحه دوباره پرداخت نکنید و برای پیگیری با پذیرنده تماس بگیرید.',
  notFoundTitle: 'لینک پرداخت معتبر نیست',
  notFoundSubtitle: 'ممکن است آدرس را اشتباه وارد کرده باشید یا لینک منقضی شده باشد.',
  orderRefLabel: 'شماره سفارش:',
  paidAtLabel: 'زمان تأیید:',
  amountLabel: 'مبلغ پرداختی:',
  instructionsSummary: 'راهنمای پرداخت سریع کارت‌به‌کارت (3 مرحله)',
  steps: [
    'دکمه «کپی شماره کارت» را بزنید تا شماره کارت با ارقام انگلیسی کپی شود.',
    'همراه بانک خود را باز کرده و دقیقاً مبلغ نمایش‌داده‌شده به ریال (همراه با کد یکتا) را انتقال دهید.',
    'چند ثانیه منتظر بمانید تا تأیید خودکار انجام شود یا دکمه «پرداخت کردم؟» را لمس کنید.',
  ],
  noscriptHint: 'جاوااسکریپت در مرورگر شما غیرفعال است؛ شماره کارت و مبلغ را به صورت دستی در همراه بانک وارد کنید.',
  supportPrefix: 'پشتیبانی پذیرنده:',
  supportTelegram: 'پشتیبانی تلگرام',
  supportPhone: 'تماس با پشتیبانی',
  poweredBy: 'قدرت‌گرفته از TazhadPAY',
  backToMerchant: 'بازگشت به پذیرنده',
  qrModalTitle: 'کد QR اطلاعات کارت‌به‌کارت',
  qrModalHint: 'شامل شماره کارت، مبلغ دقیق به ریال و شناسه سفارش',
  close: 'بستن',
  cancelPrompt: 'از پرداخت منصرف شدید؟',
  cancelAndReturn: 'لغو و بازگشت',
  cancelDialogTitle: 'این پرداخت لغو شود؟',
  cancelDialogBody:
    'اگر مبلغ را واریز کرده‌اید، لغو نکنید و چند دقیقه منتظر تأیید بمانید. پس از لغو، این لینک دیگر قابل پرداخت نیست.',
  cancelFailed: 'لغو انجام نشد. چند لحظه بعد دوباره تلاش کنید.',
  cancelPayment: 'بله، لغو شود',
  continuePayment: 'ادامه پرداخت',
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
  rialUnit: 'Rial',
  uniqueCodeLabel: 'Unique code',
  destCardLabel: 'Destination card number',
  holderLabel: 'Card holder',
  copyCard: 'Copy Card',
  copiedCard: 'Copied',
  copyAmount: 'Copy amount',
  copiedAmount: 'Copied',
  payableLabel: 'Amount to pay',
  orderAmountLabel: 'Order amount',
  exactAmountTitle: 'Pay this exact amount and it confirms by itself',
  exactAmountReason:
    'The coloured digits belong to your order alone. Do not round them and you will not need to send a receipt.',
  unitTip: 'This amount is in Rial. If your bank app asks for Toman, drop the last zero.',
  wrongAmountWarning: 'A different amount cannot be linked to your order or traced.',
  previewNotice: 'Preview only: this is not a real payment page or receipt.',
  qrButton: 'QR Code',
  openBank: 'Open Bank',
  countdownLabel: 'Expires in:',
  expiredInline: 'This payment link has expired.',
  paidButton: 'I Have Paid: Check Status',
  checkingPayment: 'Waiting for the bank deposit message...',
  stillWaiting:
    'The bank deposit message has not arrived yet. Check the exact amount and destination card, then wait a few minutes; this page confirms by itself.',
  checkFailed: 'Could not check. Check your connection and try again shortly; if you have already paid, do not pay again.',
  loadFailedTitle: 'The payment page could not load',
  loadFailedHint: 'This is temporary. Wait a few seconds and try again; if you have already paid, do not pay again.',
  retry: 'Try again',
  paidTitle: 'Payment Confirmed',
  paidSubtitle: 'Your card-to-card transfer has been automatically verified.',
  paidReviewTitle: 'Transfer Received, Pending Merchant Review',
  paidReviewSubtitle:
    'Your transfer was received and awaits final approval from the merchant. Do not pay again.',
  supportWebsite: 'Support Desk',
  expiredTitle: 'Payment Link Expired',
  expiredSubtitle: 'If you have not paid yet, return to the merchant for a new payment link.',
  cancelledTitle: 'Payment Link Cancelled',
  cancelledSubtitle: 'This link was cancelled. Do not transfer any money.',
  expiredPaidNotice:
    'If you already paid, do not pay again. Your transfer is still being checked; keep the bank receipt and contact support with your order reference.',
  cancelledPaidNotice:
    'If you paid before it was cancelled, do not pay again. Keep the bank receipt and contact support with your order reference.',
  finalCheckTitle: 'Running a final check for your transfer',
  finalCheckSubtitle:
    'The payment window has ended. If you paid, keep this page open and do not pay again. If you have not paid, do not transfer now.',
  reversedTitle: 'The bank returned this transfer',
  reversedSubtitle: 'Do not pay again on this page. Contact the merchant to follow up.',
  notFoundTitle: 'Invalid Payment Link',
  notFoundSubtitle: 'The payment link does not exist or could not be found.',
  orderRefLabel: 'Order Ref:',
  paidAtLabel: 'Confirmed At:',
  amountLabel: 'Total Paid:',
  instructionsSummary: 'How to pay via card-to-card (3 quick steps)',
  steps: [
    'Tap Copy Card to place the 16-digit Latin card number on your clipboard.',
    'Open your Iranian bank app and transfer the exact Rial total including the unique code.',
    'Return here or tap I Have Paid; confirmation is automatic once the bank message arrives.',
  ],
  noscriptHint: 'JavaScript is disabled. Copy the Latin card number and exact amount above manually.',
  supportPrefix: 'Merchant Support:',
  supportTelegram: 'Telegram Support',
  supportPhone: 'Call Support',
  poweredBy: 'Powered by TazhadPAY',
  backToMerchant: 'Return to Merchant',
  qrModalTitle: 'Card-to-Card Payment QR',
  qrModalHint: 'Contains destination card, exact Rial amount, and order reference',
  close: 'Close',
  cancelPrompt: 'Changed your mind?',
  cancelAndReturn: 'Cancel and return',
  cancelDialogTitle: 'Cancel this payment?',
  cancelDialogBody:
    'If you have already transferred the money, do not cancel; wait a few minutes for confirmation. A cancelled link can no longer be paid.',
  cancelFailed: 'Could not cancel. Try again in a moment.',
  cancelPayment: 'Yes, cancel',
  continuePayment: 'Keep paying',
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
