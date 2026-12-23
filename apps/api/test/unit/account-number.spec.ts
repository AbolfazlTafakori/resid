import { normalizeBankText } from '@resid/shared';
import { describe, expect, it } from 'vitest';
import {
  findCardsByAccount,
  readAccountNumber,
} from '../../src/modules/bank-patterns/account-number';
import {
  type MerchantCard,
  resolveReceivingCards,
} from '../../src/modules/ingest/receiving-cards';

const card = (id: string, bankCode: string, accountNumber: string | null, extra = {}): MerchantCard => ({
  id,
  bankCode,
  accountNumber,
  cardNumberMasked: `6104-33**-****-${id}`,
  sheba: '',
  status: 'active',
  ...extra,
});

describe('readAccountNumber', () => {
  it.each([
    ['حساب9800000015\nواریز100,000,000\nمانده174,020,540', '9800000015'],
    ['انتقال اينترنت:\u200E+2,007,160\u200E\nحساب:710000000022\nمانده:2,412,631', '710000000022'],
    ['واریز به حساب \u200E۰۳۱۰۵۵۸۹\u200E\nمبلغ: ۱۰٬۰۴۷ ریال', '03105589'],
    ['واریز به حساب 204-8100\nمبلغ: 1,000', '2048100'],
    ['واریز به حساب شماره: 0201.123.45', '020112345'],
    ['حساب ****1234\nواریز 5,000', '*1234'],
  ])('reads %j', (body, expected) => {
    expect(readAccountNumber(normalizeBankText(body))).toBe(expected);
  });

  it.each([
    'واریز به حساب\nمبلغ: 640,210 ریال',
    'واریز به حساب 640,210 ریال',
    'واریز به حساب 640210 ریال',
    'مانده حساب: 5000000',
    'موجودی حساب 5000000',
    'واریز به حساب 1405/10/01',
    'واریز به حساب 0930-14:51',
    'حساب شما نشست.',
  ])('finds no account in %j', (body) => {
    expect(readAccountNumber(normalizeBankText(body))).toBeUndefined();
  });
});

describe('findCardsByAccount', () => {
  const ids = (cards: MerchantCard[], account: string) =>
    findCardsByAccount(cards, account).map((c) => c.id);

  it('prefers the exact number, ignoring leading zeros', () => {
    const cards = [card('1', 'mellat', '9800000015'), card('2', 'mellat', '0015')];
    expect(ids(cards, '009800000015')).toEqual(['1']);
  });

  it('accepts a shortened or masked number', () => {
    const cards = [card('1', 'melli', '0101234567001'), card('2', 'melli', '0101234568002')];
    expect(ids(cards, '67001')).toEqual(['1']);
    expect(ids(cards, '010*002')).toEqual(['2']);
    expect(ids(cards, '010*9999')).toEqual([]);
  });

  it('falls back to the IBAN only while the card has no account number', () => {
    const sheba = 'IR000120000000009800000015';
    expect(ids([card('1', 'mellat', null, { sheba })], '9800000015')).toEqual(['1']);
    expect(ids([card('1', 'mellat', '9800000023', { sheba })], '9800000015')).toEqual([]);
  });
});

describe('resolveReceivingCards', () => {
  const phone = { cardId: '1' };
  const cards = [
    card('1', 'mellat', '9800000015'),
    card('2', 'mellat', '9800000023'),
    card('3', 'maskan', null),
  ];
  const resolve = (message: Parameters<typeof resolveReceivingCards>[2], own = cards) =>
    resolveReceivingCards(own, phone, message).cardIds;

  it('uses the account number, then the bank, then the paired card', () => {
    expect(resolve({ bankCode: 'mellat', accountNumber: '9800000023' })).toEqual(['2']);
    expect(resolve({ bankCode: 'maskan', accountNumber: '710000000022' })).toEqual(['3']);
    expect(resolve({ bankCode: 'mellat' })).toEqual(['1']);
    expect(resolve({ bankCode: 'saman' })).toEqual(['1']);
  });

  it('accepts no card when every card of the bank has another account number', () => {
    expect(resolve({ bankCode: 'mellat', accountNumber: '9811111111' })).toEqual([]);
  });

  it('gives an unregistered account to the only card still missing its number', () => {
    const own = [card('1', 'mellat', null), card('2', 'mellat', '9800000023')];
    expect(resolve({ bankCode: 'mellat', accountNumber: '9811111111' }, own)).toEqual(['1']);
    expect(
      resolve({ bankCode: 'mellat', accountNumber: '9811111111' }, [
        card('1', 'mellat', '9800000015'),
        card('2', 'mellat', null),
      ]),
    ).toEqual(['2']);
  });
});
