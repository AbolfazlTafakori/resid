import type { PublicPaymentLink } from '@resid/shared';
import type { InlineButton } from './telegram.client';

/** Telegram shows Latin digits as they are; Persian ones read better in a Persian sentence. */
const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

function fa(input: string | number): string {
  return String(input).replace(/[0-9]/g, (d) => PERSIAN_DIGITS[Number(d)] ?? d);
}

function grouped(n: number): string {
  return Math.trunc(n).toLocaleString('en-US');
}

function minutesLeft(expiresAt: string): number {
  return Math.max(0, Math.ceil((new Date(expiresAt).getTime() - Date.now()) / 60_000));
}

/**
 * What the customer is asked to do, as one message.
 *
 * The amount and the card sit inside <code>, because in Telegram a tap on those copies them. That
 * matters more than it looks: the amount must be transferred to the Rial with no rounding or the
 * deposit cannot be told from anyone else's, and a customer retyping sixteen digits from a chat is
 * the likeliest way for this to go wrong.
 */
export function paymentMessage(link: PublicPaymentLink): { text: string; buttons: InlineButton[][] } {
  const left = minutesLeft(link.expires_at);
  const lines = [
    `<b>${link.merchant_name}</b>`,
    '',
    'مبلغ را دقیقاً به همین اندازه واریز کنید (برای کپی، روی آن بزنید):',
    `<code>${grouped(link.total_amount_rial)}</code> ریال`,
    `معادل ${fa(grouped(Math.floor(link.total_amount_rial / 10)))} تومان`,
    '',
    'به این کارت:',
    `<code>${link.card_number.replace(/\s/g, '')}</code>`,
    `${link.bank_name_fa}${link.card_holder_name ? ` — ${link.card_holder_name}` : ''}`,
    '',
    `⏳ تا ${fa(left)} دقیقه‌ی دیگر معتبر است.`,
    '',
    '<i>رقم‌های آخر مبلغ مخصوص همین خرید است. اگر مبلغ را رند کنید، واریزتان به این خرید وصل نمی‌شود.</i>',
  ];
  if (link.is_card_masked) {
    lines.push('', '<i>شماره‌ی کارت بنا بر تنظیمات فروشنده ناقص نمایش داده می‌شود.</i>');
  }
  return {
    text: lines.join('\n'),
    buttons: [
      [{ text: '✅ پرداخت کردم', callback_data: 'paid' }],
      [{ text: '✖️ انصراف', callback_data: 'cancel' }],
    ],
  };
}

export function confirmedMessage(link: PublicPaymentLink): string {
  return [
    '✅ <b>پرداخت شما تأیید شد</b>',
    '',
    `فروشگاه: ${link.merchant_name}`,
    `مبلغ: ${grouped(link.total_amount_rial)} ریال`,
    `شماره‌ی سفارش: <code>${link.order_ref}</code>`,
    '',
    'سفارش شما به فروشگاه اعلام شد. نیازی به فرستادن رسید نیست.',
  ].join('\n');
}

export function notYetMessage(link: PublicPaymentLink): string {
  return [
    'هنوز واریزی به این مبلغ نرسیده است.',
    '',
    'اگر همین حالا پرداخت کرده‌اید، معمولاً چند ثانیه تا یکی دو دقیقه طول می‌کشد. دوباره «پرداخت کردم» را بزنید.',
    '',
    `اگر مبلغ را متفاوت واریز کرده‌اید، به خودکار تأیید نمی‌شود؛ با پشتیبانی ${link.merchant_name} تماس بگیرید.`,
  ].join('\n');
}

export function closedMessage(status: PublicPaymentLink['status']): string {
  switch (status) {
    case 'expired':
      return '⌛️ مهلت این پرداخت تمام شد.\n\nاگر هنوز می‌خواهید خرید کنید، از فروشگاه یک پرداخت تازه بگیرید.';
    case 'cancelled':
      return '✖️ این پرداخت لغو شد.\n\nاگر اشتباه لغو کردید، از فروشگاه یک پرداخت تازه بگیرید.';
    case 'reversed':
      return '↩️ این پرداخت برگشت خورد.\n\nبرای پیگیری با پشتیبانی فروشگاه تماس بگیرید.';
    case 'paid_review':
      return '⏳ واریز شما رسید و در حال بررسی است. نتیجه همین‌جا اعلام می‌شود.';
    default:
      return 'این پرداخت دیگر باز نیست.';
  }
}

export const UNKNOWN_TOKEN =
  'این لینک پرداخت معتبر نیست یا منقضی شده است.\n\nاز فروشگاه یک پرداخت تازه بگیرید.';

export const TAKEN_BY_SOMEONE_ELSE =
  'این پرداخت پیش‌تر در حساب تلگرام دیگری باز شده و فقط همان‌جا قابل پیگیری است.';

export const NO_PAYLOAD = [
  'سلام 👋',
  '',
  'این ربات برای پرداخت خریدهای فروشگاه‌هایی است که از رسید استفاده می‌کنند.',
  '',
  'برای پرداخت، از داخل ربات همان فروشگاه روی دکمه‌ی پرداخت بزنید تا به اینجا هدایت شوید.',
].join('\n');
