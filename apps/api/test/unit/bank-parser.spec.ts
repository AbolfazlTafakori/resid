import { BANK_CATALOG } from '@resid/db';
import { describe, expect, it } from 'vitest';
import {
  type BankPatternCandidate,
  extractReversalDetails,
  isReversalMessage,
  parseBankMessage,
  parseSinglePattern,
  validatePatternSafety,
} from '../../src/modules/bank-patterns/bank-parser';

const patterns: BankPatternCandidate[] = [
  {
    id: '00000000-0000-0000-0000-000000000001',
    bankCode: 'melli',
    priority: 10,
    regex:
      '(?:بانک\\s*ملی|واریز|انتقال\\s+به\\s+کارت)[\\s\\S]*?(?:کارت\\s*\\*?(\\d{4})[\\s\\S]*?)?(?:مبلغ|واریز)\\s*[:\\s\\+]*([\\d۰-۹,٬]+)\\s*(ریال|تومان)?(?:[\\s\\S]*?پیگیری\\s*[:\\s]*([\\d۰-۹]+))?',
    fields: {
      cardLast4Group: 1,
      amountGroup: 2,
      unitGroup: 3,
      refGroup: 4,
      amountUnit: 'rial',
      creditKeywords: ['واریز', 'انتقال به کارت', 'بستانکار'],
      debitKeywords: ['برداشت', 'انتقال از', 'خرید'],
    },
    version: 1,
  },
  {
    id: '00000000-0000-0000-0000-000000000002',
    bankCode: 'mellat',
    priority: 20,
    regex:
      'بانک\\s*ملت[\\s\\S]*?(?:واریز|بستانکار)[\\s\\S]*?مبلغ\\s*[:\\s\\+]*([\\d۰-۹,٬]+)\\s*(ریال|تومان)?(?:[\\s\\S]*?کارت\\s*\\*?(\\d{4}))?',
    fields: {
      amountGroup: 1,
      unitGroup: 2,
      cardLast4Group: 3,
      amountUnit: 'rial',
      creditKeywords: ['واریز', 'بستانکار'],
      debitKeywords: ['برداشت', 'انتقال وجه از'],
    },
    version: 1,
  },
  {
    id: '00000000-0000-0000-0000-000000000003',
    bankCode: 'saman',
    priority: 30,
    regex:
      '(?:بانک\\s*سامان|بلو)[\\s\\S]*?(?:واریز|دریافت)[\\s\\S]*?(?:مبلغ\\s*[:\\s\\+]*)?([\\d۰-۹,٬]+)\\s*(ریال|تومان)?(?:[\\s\\S]*?کارت\\s*\\*?(\\d{4}))?',
    fields: {
      amountGroup: 1,
      unitGroup: 2,
      cardLast4Group: 3,
      amountUnit: 'rial',
      creditKeywords: ['واریز', 'دریافت'],
      debitKeywords: ['برداشت', 'انتقال از'],
    },
    version: 1,
  },
];

const senders = [
  { bankCode: 'melli', sender: 'BankMelli' },
  { bankCode: 'mellat', sender: 'BankMellat' },
  { bankCode: 'saman', sender: 'BluBank' },
];

describe('Iranian Bank SMS Parser', () => {
  it('parses Bank Melli SMS with Persian digits and card last4', () => {
    const res = parseBankMessage({
      sender: 'BankMelli',
      body: 'بانک ملی ایران\nانتقال به کارت *1234\nمبلغ: ۱۰٬۰۴۵ ریال\nمانده: ۱۵٬۰۰۰٬۰۰۰ ریال\nپیگیری: 882144',
      patterns,
      senders,
    });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.parsed.bankCode).toBe('melli');
      expect(res.parsed.amountRial).toBe(10045);
      expect(res.parsed.cardLast4).toBe('1234');
      expect(res.parsed.reference).toBe('882144');
    }
  });

  it('parses Bank Mellat credit SMS', () => {
    const res = parseBankMessage({
      sender: 'BankMellat',
      body: 'بانک ملت\nواریز به حساب\nمبلغ +250,077 ریال\nکارت *5678\nمانده 9,000,000',
      patterns,
      senders,
    });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.parsed.bankCode).toBe('mellat');
      expect(res.parsed.amountRial).toBe(250077);
      expect(res.parsed.cardLast4).toBe('5678');
    }
  });

  it('parses Saman/Blu notification in Toman and converts strictly to integer Rial (* 10)', () => {
    const res = parseBankMessage({
      sender: 'BluBank',
      body: 'بلو\nواریز به حساب\nمبلغ 50,012 تومان\nکارت *9012',
      patterns,
      senders,
    });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.parsed.bankCode).toBe('saman');
      expect(res.parsed.amountUnit).toBe('toman');
      expect(res.parsed.amountRial).toBe(500120);
      expect(res.parsed.cardLast4).toBe('9012');
    }
  });

  it('rejects debit/withdrawal bank SMS', () => {
    const res = parseBankMessage({
      sender: 'BankMelli',
      body: 'بانک ملی ایران\nبرداشت از حساب\nمبلغ: 500,000 ریال',
      patterns,
      senders,
    });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.reason).toBe('DEBIT_OR_NON_CREDIT_MESSAGE');
    }
  });

  it('rejects a FAILED deposit SMS even when it contains a credit keyword (reversal guard)', () => {
    const res = parseBankMessage({
      sender: 'BankMelli',
      body: 'بانک ملی ایران\nواریز ناموفق\nمبلغ: 500,000 ریال\nکارت *1234',
      patterns,
      senders,
    });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toBe('REVERSAL_OR_FAILED_MESSAGE');
  });

  it('rejects a REVERSED (برگشت) deposit SMS', () => {
    const res = parseBankMessage({
      sender: 'BankMellat',
      body: 'بانک ملت\nتراکنش برگشت خورد\nواریز مبلغ: 250,000 ریال\nکارت *5678',
      patterns,
      senders,
    });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toBe('REVERSAL_OR_FAILED_MESSAGE');
  });

  it('catches a debit keyword split by a stray space ("بر داشت")', () => {
    const res = parseBankMessage({
      sender: 'BankMelli',
      body: 'بانک ملی ایران\nبر داشت از حساب\nمبلغ: 500,000 ریال',
      patterns,
      senders,
    });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toBe('DEBIT_OR_NON_CREDIT_MESSAGE');
  });

  it('fails closed on ambiguous space-separated amounts, but accepts valid 3-digit grouping', () => {
    const catalogPatterns: BankPatternCandidate[] = BANK_CATALOG.map((bank, i) => ({
      id: `cat-${i}`,
      bankCode: bank.bankCode,
      priority: bank.priority,
      regex: bank.regex,
      fields: bank.fields,
      version: 1,
    }));
    const catalogSenders = BANK_CATALOG.flatMap((bank) =>
      bank.senders.map((sender) => ({ bankCode: bank.bankCode, sender })),
    );

    const ambiguous = parseBankMessage({
      sender: 'BankMelli',
      body: 'بانک ملی ایران\nواریز به حساب\nمبلغ: 10 143000 ریال',
      patterns: catalogPatterns,
      senders: catalogSenders,
    });
    expect(ambiguous.ok).toBe(false);
    if (!ambiguous.ok) expect(ambiguous.reason).toBe('AMBIGUOUS_AMOUNT_SPACING');

    const validGrouping = parseBankMessage({
      sender: '+9830009417',
      body: 'بانک ملی ایران\nواریز مبلغ ۱۵ ۰۳۲ تومان\nبه کارت 6037-99**-****-1234',
      patterns: catalogPatterns,
      senders: catalogSenders,
    });
    expect(validGrouping.ok).toBe(true);
    if (validGrouping.ok) expect(validGrouping.parsed.amountRial).toBe(150320);
  });

  it('detects reversal messages and extracts their amount + card for clawback linking', () => {
    const catalogPatterns: BankPatternCandidate[] = BANK_CATALOG.map((bank, i) => ({
      id: `cat-${i}`,
      bankCode: bank.bankCode,
      priority: bank.priority,
      regex: bank.regex,
      fields: bank.fields,
      version: 1,
    }));
    const catalogSenders = BANK_CATALOG.flatMap((bank) =>
      bank.senders.map((sender) => ({ bankCode: bank.bankCode, sender })),
    );

    expect(isReversalMessage('بانک ملی ایران\nبرگشت واریز\nمبلغ: 500,000 ریال')).toBe(true);
    expect(isReversalMessage('بانک ملی ایران\nواریز\nمبلغ: 500,000 ریال')).toBe(false);

    const reversal = extractReversalDetails({
      sender: 'BankMelli',
      body: 'بانک ملی ایران\nبرگشت واریز\nمبلغ: 500,000 ریال\nکارت *1234',
      patterns: catalogPatterns,
      senders: catalogSenders,
    });
    expect(reversal.ok).toBe(true);
    if (reversal.ok) {
      expect(reversal.amountRial).toBe(500000);
      expect(reversal.cardLast4).toBe('1234');
    }

    // a normal credit message is not treated as a reversal
    const notReversal = extractReversalDetails({
      sender: 'BankMelli',
      body: 'بانک ملی ایران\nواریز\nمبلغ: 500,000 ریال',
      patterns: catalogPatterns,
      senders: catalogSenders,
    });
    expect(notReversal.ok).toBe(false);
  });

  it('rejects catastrophic ReDoS patterns statically and bounds execution under 100ms (B1)', () => {
    expect(validatePatternSafety('(a+)+$').ok).toBe(false);
    expect(validatePatternSafety('(?<amount>a+)+$').ok).toBe(false);
    expect(validatePatternSafety('([a-zA-Z]+)*$').ok).toBe(false);
    expect(validatePatternSafety('(a|aa)+$').ok).toBe(false);
    expect(validatePatternSafety('(.*a){10}$').ok).toBe(false);
    const validRes = validatePatternSafety('(?<amount>[0-9,]+)');
    expect(validRes.ok, validRes.reason).toBe(true);
    const persianRes = validatePatternSafety('تست‌تومان\\s+واریز\\s+([\\d۰-۹,٬]+)\\s*(تومان)');
    expect(persianRes.ok, persianRes.reason).toBe(true);
    for (const bank of BANK_CATALOG) {
      const check = validatePatternSafety(bank.regex);
      expect(check.ok, `${bank.bankCode}: ${check.reason ?? ''}`).toBe(true);
    }

    const malicious: BankPatternCandidate = {
      id: 'evil-redos',
      bankCode: 'melli',
      priority: 1,
      regex: '^(a+)+$',
      fields: {
        amountGroup: 1,
        amountUnit: 'rial',
        creditKeywords: [],
        debitKeywords: [],
      },
      version: 1,
    };

    const start = performance.now();
    const res = parseSinglePattern({
      pattern: malicious,
      normalizedBody: `${'a'.repeat(35)}!`,
    });
    const elapsedMs = performance.now() - start;

    expect(res.ok).toBe(false);
    expect(elapsedMs).toBeLessThan(100);
  }, 15_000);

  it('parses real compact Bank Mellat account SMS (حساب/واریز/مانده) without بانک ملت in body and rejects برداشت', () => {
    const unifiedMellatRegex =
      '^(?=[\\s\\S]*?(?:بانک\\s*ملت|حساب\\s*[:\\-]?\\s*[0-9۰-۹٠-٩\\-]+\\s*[\\r\\n]+\\s*(?:واریز|بستانکار)))(?=[\\s\\S]*?(?:مبلغ(?:\\s*واریزی)?|بستانکار|شارژ\\s*کیف\\s*پول|واریز(?:\\s*مبلغ)?|دریافت\\s*وجه|انتقال\\s*به\\s*کارت(?:\\s*شما)?)\\s*[:\\s\\+]*([0-9۰-۹٠-٩](?:[,٬، \\t]?[0-9۰-۹٠-٩])*)\\s*(ریال|تومان|تومن)?)(?=[\\s\\S]*?(?:کارت(?:\\s*مقصد)?|شماره\\s*کارت|به\\s*کارت(?:\\s*شما)?)[^\\n]{0,28}?(?:[*×xX\\-]+|\\s|[:\\-])\\s*([0-9۰-۹٠-٩]{4})(?![0-9۰-۹٠-٩]|\\*|-)|)(?=[\\s\\S]*?(?:پیگیری|رهگیری|شماره\\s*مرجع|مرجع|سند)\\s*[:\\s#\\-]*([0-9۰-۹٠-٩A-Za-z\\-]{4,24})|)';
    expect(validatePatternSafety(unifiedMellatRegex).ok).toBe(true);

    const mellatPattern: BankPatternCandidate = {
      id: '00000000-0000-0000-0000-000000000099',
      bankCode: 'mellat',
      priority: 10,
      regex: unifiedMellatRegex,
      fields: {
        amountGroup: 1,
        unitGroup: 2,
        cardLast4Group: 3,
        refGroup: 4,
        amountUnit: 'rial',
        creditKeywords: ['واریز', 'انتقال به کارت', 'بستانکار', 'دریافت'],
        debitKeywords: ['برداشت', 'انتقال از', 'خرید'],
      },
      version: 1,
    };

    const compactCredit = parseBankMessage({
      sender: 'Bank Mellat',
      body: 'حساب9854948015\nواریز2,006,430\nمانده79,114,492\n05/09/25-04:19',
      patterns: [mellatPattern],
      senders: [{ bankCode: 'mellat', sender: 'Bank Mellat' }],
    });
    expect(compactCredit.ok).toBe(true);
    if (compactCredit.ok) {
      expect(compactCredit.parsed.amountRial).toBe(2006430);
      expect(compactCredit.parsed.amountUnit).toBe('rial');
    }

    const persianColonCredit = parseBankMessage({
      sender: 'Bank Mellat',
      body: 'حساب: ۹۸۵۴۹۴۸۰۱۵\nواریز: +۲٬۰۰۶٬۴۳۰ ریال\nمانده: ۷۹٬۱۱۴٬۴۹۲',
      patterns: [mellatPattern],
      senders: [{ bankCode: 'mellat', sender: 'Bank Mellat' }],
    });
    expect(persianColonCredit.ok).toBe(true);
    if (persianColonCredit.ok) {
      expect(persianColonCredit.parsed.amountRial).toBe(2006430);
    }

    const shatabTomanCredit = parseBankMessage({
      sender: 'BankMellat',
      body: 'به‌پرداخت بانک ملت\nانتقال به کارت شما\nمبلغ: ۲۵,۰۳۱ تومان\nکارت *۶۳۴۱',
      patterns: [mellatPattern],
      senders: [{ bankCode: 'mellat', sender: 'BankMellat' }],
    });
    expect(shatabTomanCredit.ok).toBe(true);
    if (shatabTomanCredit.ok) {
      expect(shatabTomanCredit.parsed.amountRial).toBe(250310);
      expect(shatabTomanCredit.parsed.cardLast4).toBe('6341');
    }

    const compactDebit = parseBankMessage({
      sender: 'Bank Mellat',
      body: 'حساب2976553322\nبرداشت2,007,380\nمانده1,364,102\n05/09/25-04:04',
      patterns: [mellatPattern],
      senders: [{ bankCode: 'mellat', sender: 'Bank Mellat' }],
    });
    expect(compactDebit.ok).toBe(false);
    if (!compactDebit.ok) {
      expect(compactDebit.reason).toBe('DEBIT_OR_NON_CREDIT_MESSAGE');
    }
  });
});
