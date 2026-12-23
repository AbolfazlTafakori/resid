import { describe, expect, it } from 'vitest';
import {
  closedMessage,
  confirmedMessage,
  paymentMessage,
} from '../../src/modules/telegram/telegram.view';

function link(over: Record<string, unknown> = {}) {
  return {
    id: 'abc123',
    status: 'pending',
    order_ref: 'PL-test',
    base_amount_rial: 250_000,
    code: 1_230,
    total_amount_rial: 251_230,
    total_toman: 25_123,
    card_number: '6037 9999 8888 7777',
    card_number_masked: '6037-99**-****-7777',
    is_card_masked: false,
    card_holder_name: 'نگار شریفی',
    bank_code: 'melli',
    bank_name_fa: 'بانک ملی ایران',
    bank_logo_key: 'melli',
    merchant_name: 'فروشگاه نمونه',
    support_telegram: null,
    support_phone: null,
    hide_powered_by: false,
    callback_url: null,
    brand: {},
    expires_at: new Date(Date.now() + 15 * 60_000).toISOString(),
    paid_at: null,
    updated_at: new Date().toISOString(),
    viewed_at: null,
    ...over,
  } as unknown as Parameters<typeof paymentMessage>[0];
}

describe('what the bot shows a payer', () => {
  it('puts the exact amount and the card where a tap copies them', () => {
    const { text } = paymentMessage(link());
    // Telegram copies the contents of <code> on tap. Getting either of these by hand is how a
    // payment ends up unmatched, so both must be in there, and the amount without rounding.
    expect(text).toContain('<code>251,230</code>');
    expect(text).toContain('<code>6037999988887777</code>');
  });

  it('warns that a rounded amount will not be matched', () => {
    const { text } = paymentMessage(link());
    expect(text).toContain('رند');
  });

  it('offers paying and cancelling, and nothing else', () => {
    const { buttons } = paymentMessage(link());
    expect(buttons.flat().map((b) => b.callback_data)).toEqual(['paid', 'cancel']);
  });

  it('says the card is partly hidden only when it actually is', () => {
    expect(paymentMessage(link()).text).not.toContain('ناقص');
    expect(paymentMessage(link({ is_card_masked: true })).text).toContain('ناقص');
  });

  it('never leaves a payer without an explanation when a payment is closed', () => {
    for (const status of ['expired', 'cancelled', 'reversed', 'paid_review'] as const) {
      expect(closedMessage(status).length).toBeGreaterThan(20);
    }
  });

  it('tells a paid customer their order reference, so they can be found', () => {
    const text = confirmedMessage(link({ status: 'paid' }));
    expect(text).toContain('PL-test');
    expect(text).toContain('تأیید شد');
  });
});
