import { describe, expect, it } from 'vitest';
import {
  buildConfirmDescriptionFa,
  confirmRiskReason,
  preselectedOrderId,
  formatAmountDiffFa,
  formatFailureHintFa,
  formatFailureReasonFa,
  isConfirmableOrderStatus,
} from '../src/lib/format';

describe('failure reasons', () => {
  it('translates the codes the API actually sends and gives the next step', () => {
    expect(formatFailureReasonFa('ROUNDED_AMOUNT')).toBe('مشتری مبلغ را بدون کد یکتا واریز کرده است');
    expect(formatFailureHintFa('ROUNDED_AMOUNT')).toBe('سفارش پیشنهادی را بررسی و دستی تأیید کنید.');
  });

  it('labels an unknown code as unknown and keeps the code', () => {
    expect(formatFailureReasonFa('SOMETHING_NEW')).toBe('نامشخص (SOMETHING_NEW)');
    expect(formatFailureHintFa('SOMETHING_NEW')).toBeNull();
    expect(formatFailureReasonFa(null)).toBe('—');
  });
});

describe('manual confirmation', () => {
  it('adds a spoof warning only for an untrusted sender', () => {
    expect(buildConfirmDescriptionFa('تأیید؟', 'UNTRUSTED_SENDER')).toMatch(/^هشدار:.*تأیید؟$/);
    expect(buildConfirmDescriptionFa('تأیید؟', 'LATE_PAYMENT')).toBe('تأیید؟');
  });

  it('allows open and expired orders but never cancelled or settled ones', () => {
    for (const status of [undefined, 'pending', 'cooling', 'expired']) {
      expect(isConfirmableOrderStatus(status)).toBe(true);
    }
    for (const status of ['cancelled', 'paid', 'paid_review', 'reversed']) {
      expect(isConfirmableOrderStatus(status)).toBe(false);
    }
  });

  it('preselects the first candidate that can be confirmed', () => {
    const candidates = [
      { id: 'a', status: 'cancelled' },
      { id: 'b', status: 'expired' },
    ];
    expect(preselectedOrderId(candidates)).toBe('b');
    expect(preselectedOrderId([{ id: 'a', status: 'cancelled' }])).toBe('');
    expect(preselectedOrderId([{ id: 'a', status: 'pending', amount_diff_rial: -410 }])).toBe('');
    expect(preselectedOrderId(undefined)).toBe('');
    expect(
      preselectedOrderId([
        { id: 'a', status: 'pending' },
        { id: 'b', status: 'pending' },
      ]),
    ).toBe('');
  });

  it('warns about a personal sender whatever the rejection reason was', () => {
    const failure_reason = 'NO_PATTERN_MATCHED';
    expect(confirmRiskReason({ sender: '+989121234567', failure_reason })).toBe('UNTRUSTED_SENDER');
    expect(confirmRiskReason({ sender: 'Bank Mellat', failure_reason })).toBe(failure_reason);
    expect(confirmRiskReason(undefined)).toBeNull();
  });

  it('shows an operator note as written', () => {
    expect(formatFailureReasonFa('پیام تکراری')).toBe('پیام تکراری');
    expect(formatFailureReasonFa('SOMETHING_NEW')).toBe('نامشخص (SOMETHING_NEW)');
  });

  it('shows an amount difference only when there is one', () => {
    expect(formatAmountDiffFa(-410)).toBe('اختلاف: -410 ریال');
    expect(formatAmountDiffFa(1000)).toBe('اختلاف: +1,000 ریال');
    expect(formatAmountDiffFa(0)).toBeNull();
    expect(formatAmountDiffFa(undefined)).toBeNull();
  });
});
