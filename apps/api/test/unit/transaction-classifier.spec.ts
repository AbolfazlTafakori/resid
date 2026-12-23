import { normalizeBankText, TRANSACTION_KINDS, type TransactionKind } from '@resid/shared';
import { describe, expect, it } from 'vitest';
import { classifyTransaction, isClawback } from '../../src/modules/bank-patterns/transaction-classifier';
import { isSameDeposit } from '../../src/modules/ingest/duplicate-deposit';

function classify(body: string) {
  return classifyTransaction(normalizeBankText(body));
}

const CREDIT_CASES: ReadonlyArray<[TransactionKind, string]> = [
  ['card_transfer', 'بانک ملی ایران\nانتقال به کارت *1234\nمبلغ: 500,000 ریال'],
  ['card_transfer', 'بانک ملی ایران\nواریز شتابی\nمبلغ: ۵۰۰,۰۰۰ ریال'],
  ['card_transfer', 'کیلید آینده\nدریافت وجه کارت‌به‌کارت\nمبلغ: ۵۳،۰۲۲ تومان'],
  ['account_transfer', 'بانک ملت\nواریز حساب به حساب\nمبلغ: 500,000 ریال'],
  ['account_transfer', 'بانک ملت\nانتقال داخلی، واریز\nمبلغ: ٥٠٠,٠٠٠ ريال'],
  ['interbank_transfer', 'بانک سامان\nواریز پایا\nمبلغ: 500,000 ریال'],
  ['interbank_transfer', 'بانک سامان\nواریز ساتنا\nمبلغ: 500,000 ریال'],
  ['interbank_transfer', 'بانک سامان\nواریز پل\nمبلغ: 50,000 تومان'],
  ['deposit', 'حساب9854948015\nواریز2,006,430\nمانده79,114,492\n05/09/25-04:19'],
  ['deposit', 'انتقال:1,000,000+\nحساب:12345\nمانده:5,000,000'],
  ['wallet_topup', 'دیجی‌پی\nشارژ کیف پول\nمبلغ: ۵۵,۰۴۲ تومان'],
  ['cash_or_cheque', 'بانک ملی\nواریز نقدی\nمبلغ: 500,000 ریال'],
  ['cash_or_cheque', 'بانک ملی\nواریز وصول چک\nمبلغ: 500,000 ریال'],
  ['merchant_settlement', 'بانک ملت\nواریز تسویه پایانه فروش\nمبلغ: 500,000 ریال'],
  ['merchant_settlement', 'بانک ملت\nواریز کارت‌خوان\nمبلغ: 500,000 ریال'],
  ['interest', 'بانک سپه\nواریز سود سپرده\nمبلغ: 500,000 ریال'],
  ['payroll_or_loan', 'بانک سپه\nواریز حقوق\nمبلغ: 500,000 ریال'],
  ['payroll_or_loan', 'بانک سپه\nواریز یارانه نقدی\nمبلغ: 500,000 ریال'],
  ['payroll_or_loan', 'بانک سپه\nواریز تسهیلات وام\nمبلغ: 500,000 ریال'],
];

const REJECTED_CASES: ReadonlyArray<[TransactionKind, string]> = [
  ['otp', 'بانک ملی\nانتقال به کارت 6037****1234\nمبلغ: 500,000 ریال\nرمز پویا: 48213'],
  ['otp', 'رمز دوم\nمبلغ 500,000 واریز'],
  ['otp', 'رمز یک‌بار مصرف شما 12345\nانتقال به کارت'],
  ['otp', 'کد تأیید: 5521\nواریز 500,000'],
  ['otp', 'کد تایید واریز: 5521'],
  ['otp', 'کد ورود شما 5521'],
  ['otp', 'انتقال به کارت *1234\nمبلغ 500,000\nرمز: 482135'],
  ['reversal', 'بانک ملی\nبرگشت واریز\nمبلغ: 500,000 ریال'],
  ['reversal', 'واریز مرجوع شد\nمبلغ: 500,000'],
  ['reversal', 'ابطال تراکنش واریز 500,000'],
  ['reversal', 'واریز لغو شد 500,000'],
  ['reversal', 'واریز لغو گردید 500,000'],
  ['failed', 'واریز ناموفق\nمبلغ: 500,000'],
  ['failed', 'عدم موفقیت انتقال به کارت 500,000'],
  ['failed', 'واریز 500,000 رد شد'],
  ['failed', 'واریز رد‌شده\nمبلغ: 500,000'],
  ['pending', 'واریز در انتظار تسویه\nمبلغ: 500,000'],
  ['pending', 'واریز علی‌الحساب\nمبلغ: 500,000'],
  ['pending', 'مبلغ 500,000 واریز و مسدود شد'],
  ['debit', 'بانک ملی\nبرداشت از حساب\nمبلغ: 500,000 ریال'],
  ['debit', 'بانک ملی\nبر‌داشت\nمبلغ: 500,000 ریال'],
  ['debit', 'خرید اینترنتی\nمبلغ: 120,000 ریال'],
  ['debit', 'کسر از حساب 500,000'],
  ['debit', 'پرداخت قبض 95,000'],
  ['debit', 'مبلغ 500,000 از حساب شما به حساب مقصد واریز شد'],
  ['debit', 'از کارت شما 500,000 به کارت *1111 واریز شد'],
  ['debit', 'از سپرده شما 500,000 واریز شد به مقصد'],
  ['debit', 'مبلغ 500,000 کسر شد و به حساب مقصد واریز گردید'],
  ['debit', 'بانک سامان\nانتقال از کارت *4410\nمبلغ: 300,000 ریال'],
  ['debit', 'انتقال: 1,000,000-\nحساب:12345\nمانده:5,000,000'],
  ['debit', 'انتقال:-1,000,000\nحساب:12345'],
  ['debit', 'انتقال از حساب 123\nجهت واریز به حساب 456\nمبلغ: 500,000'],
  ['unknown', 'بانک ملی\nمبلغ: 500,000 ریال\nمانده: 1,000,000'],
  ['unknown', 'بانک ملی\nمبلغ: 500,000 ریال\nبابت واریز بدهی'],
];

/** Genuine deposits that naive substring or keyword matching would get wrong. */
const TRAP_CASES: ReadonlyArray<[TransactionKind, string]> = [
  ['deposit', 'مبلغ 500,000 ریال به حساب شما وارد شد، واریز'],
  ['deposit', 'واریز 500,000 از حساب شماره 4455'],
  ['deposit', 'انتقال از حساب 4455\nبه حساب شما\nواریز 500,000'],
  ['card_transfer', 'انتقال از کارت *4410\nبه کارت شما\n500,000+'],
  ['deposit', 'واریز 500,000 ریال\nبابت خرید کالا و برداشت'],
  ['deposit', 'واریز 500,000 ریال\nشرح: سود و حقوق'],
  ['deposit', 'واریز 500,000\nتوضیحات: پل صدر'],
  ['deposit', 'واریز 500,000 از سودابه'],
  ['card_transfer', 'بانک تجارت\nشرح: واریز کارت به کارت\nمبلغ: 100,450 ریال'],
  ['wallet_topup', 'شارژ کیف پول پذیرنده\nمبلغ: 500,000'],
  ['deposit', 'واریز 500,000 دوام'],
  ['deposit', 'واریز 500,000 اپل'],
  ['deposit', 'واریز 500,000 از شهر پلاس'],
  ['deposit', 'واریز 500,000 فروشگاه کوچک'],
  ['deposit', 'واریز 500,000 از کسرا زارعی'],
  ['deposit', 'واریز 500,000\nموجودی قابل برداشت: 900,000'],
  ['deposit', 'واریز 500,000\nمانده: 900,000-\n1403/05/09-04:19'],
];

describe('classifyTransaction', () => {
  it.each(CREDIT_CASES)('reads %s from: %s', (kind, body) => {
    expect(classify(body)).toEqual({ kind, reason: null });
    expect(TRANSACTION_KINDS[kind].direction).toBe('credit');
  });

  it.each(REJECTED_CASES)('rejects as %s: %s', (kind, body) => {
    const result = classify(body);
    expect(result.kind).toBe(kind);
    expect(result.reason).not.toBeNull();
  });

  it.each(TRAP_CASES)('keeps the genuine %s: %s', (kind, body) => {
    expect(classify(body)).toEqual({ kind, reason: null });
  });

  it.each([
    ['otp', 'OTP_MESSAGE'],
    ['reversal', 'REVERSAL_OR_FAILED_MESSAGE'],
    ['failed', 'REVERSAL_OR_FAILED_MESSAGE'],
    ['pending', 'PENDING_OR_BLOCKED_MESSAGE'],
    ['debit', 'DEBIT_OR_NON_CREDIT_MESSAGE'],
    ['unknown', 'MISSING_CREDIT_KEYWORD'],
  ])('reports %s with reason %s', (kind, reason) => {
    const body = REJECTED_CASES.find(([caseKind]) => caseKind === kind)?.[1] ?? '';
    expect(classify(body).reason).toBe(reason);
  });

  it('applies the weak-source rule to stored debit keywords and still honours custom ones', () => {
    const fields = { creditKeywords: ['واریز'], debitKeywords: ['انتقال از', 'کارمزد'] };
    expect(classifyTransaction('واریز 500,000 انتقال از کارت *4410', fields).reason).toBeNull();
    expect(classifyTransaction('واریز 500,000 کارمزد', fields).kind).toBe('debit');
  });

  it.each([
    ['بانک ملی\nبرگشت واریز\nمبلغ: 500,000 ریال', true],
    ['واریز ناموفق\nمبلغ: 500,000', true],
    ['واریز 500,000\nبابت مرجوعی کالا', false],
    ['واریز 500,000\nشرح: برگشت قرض', false],
    ['خرید ناموفق\nمبلغ: 500,000', false],
    ['برگشت خرید\nمبلغ 500,000 به حساب شما واریز شد', false],
    ['انتقال ناموفق\nمبلغ: 500,000', false],
  ])('decides whether %j undoes a paid order: %s', (body, expected) => {
    expect(isClawback(normalizeBankText(body))).toBe(expected);
    expect(classify(body).reason).not.toBeNull();
  });

  it('requires no credit word when the pattern configures none', () => {
    const fields = { creditKeywords: [], debitKeywords: [] };
    expect(classifyTransaction('مبلغ 500,000', fields)).toEqual({ kind: 'deposit', reason: null });
  });
});

describe('isSameDeposit', () => {
  const sms = { source: 'sms' as const, body: 'واریز 500,000' };
  const push = { source: 'notification' as const, body: 'بلو واریز 500,000' };

  it('treats two channels as one deposit unless their references differ', () => {
    expect(isSameDeposit(push, sms)).toBe(true);
    expect(isSameDeposit({ ...push, reference: '1111' }, { ...sms, reference: '1111' })).toBe(true);
    expect(isSameDeposit({ ...push, reference: '2222' }, { ...sms, reference: '1111' })).toBe(false);
  });
});
