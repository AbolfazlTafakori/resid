import { BANK_CATALOG } from '@resid/db';
import { AMOUNT_FIRST_BANK_PATTERN, GENERIC_BANK_PATTERN } from '@resid/db/bank-catalog';
import { describe, expect, it } from 'vitest';
import {
  type BankPatternCandidate,
  extractReversalDetails,
  GENERIC_PATTERN_ID,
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

describe('Amount safety, generic fallback and bank attribution', () => {
  const catalogPatterns: BankPatternCandidate[] = BANK_CATALOG.map((bank, i) => ({
    id: `00000000-0000-4000-9000-${String(i).padStart(12, '0')}`,
    bankCode: bank.bankCode,
    priority: bank.priority,
    regex: bank.regex,
    fields: bank.fields,
    version: 1,
  }));
  const catalogSenders = BANK_CATALOG.flatMap((bank) =>
    bank.senders.map((sender) => ({ bankCode: bank.bankCode, sender })),
  );
  const parse = (body: string, sender: string) =>
    parseBankMessage({ body, sender, patterns: catalogPatterns, senders: catalogSenders });

  /** The shape of a regex that existing databases may still store. */
  const storedPattern: BankPatternCandidate = {
    id: '00000000-0000-0000-0000-000000000077',
    bankCode: 'mellat',
    priority: 1,
    regex: '(?:مبلغ|واریز|مانده)\\s*[:\\s]*(\\d(?:[,٬، \\t]?\\d)*)',
    fields: { amountGroup: 1, amountUnit: 'rial', creditKeywords: ['واریز'], debitKeywords: [] },
    version: 1,
  };
  const parseStored = (normalizedBody: string) =>
    parseSinglePattern({ pattern: storedPattern, normalizedBody });

  it.each([
    'واریز\n05/09/25-04:19\nمبلغ: 2,006,430',
    'واریز\n04:19\nمبلغ: 2,006,430',
    'واریز 1403.05.09\nمبلغ: 2,006,430',
    'واریز\n۱۴۰۳/۰۵/۰۹\nمبلغ: ۲٬۰۰۶٬۴۳۰ ریال',
  ])('skips the date and reads the real amount: %s', (body) => {
    const res = parse(`بانک ملت\n${body}`, 'BankMellat');
    expect(res.ok && res.parsed.amountRial).toBe(2006430);
  });

  it('rejects a date captured by a stored regex', () => {
    expect(parseStored('واریز\n05/09/25-04:19\nمبلغ: 2,006,430')).toEqual({
      ok: false,
      reason: 'AMOUNT_LOOKS_LIKE_DATE',
    });
  });

  it('never returns the balance as the amount', () => {
    expect(parseStored('مانده: 79,114,492\nواریز شد')).toEqual({
      ok: false,
      reason: 'AMOUNT_GROUP_EMPTY',
    });
    expect(parse('بانک ملت\nواریز شد\nمانده بستانکار 79,114,492', 'BankMellat').ok).toBe(false);
  });

  it.each([
    ['BankMelli', 'melli', 'حساب9854948015\nواریز2,006,430\nمانده79,114,492\n05/09/25-04:19', 2006430],
    ['TejaratBank', 'tejarat', 'انتقال:1,000,000+\nحساب:12345\nمانده:5,000,000', 1000000],
    ['SinaBank', 'sina', 'انتقال: ۱۰۰,۰۰۰+ تومان\nمانده:5,000,000', 1000000],
  ])('reads compact SMS from %s as %s', (sender, bankCode, body, amountRial) => {
    const res = parse(body, sender);
    expect(res.ok, res.ok ? '' : res.reason).toBe(true);
    if (res.ok) {
      expect(res.parsed.bankCode).toBe(bankCode);
      expect(res.parsed.amountRial).toBe(amountRial);
      expect(res.parsed.transactionKind).toBe('deposit');
    }
  });

  it('identifies the built-in pattern and never uses it for an unknown sender', () => {
    const body = 'انتقال:1,000,000+\nمانده:5,000,000';
    const res = parse(body, 'TejaratBank');
    expect(res.ok && res.parsed.patternId).toBe(GENERIC_PATTERN_ID);
    expect(res.ok && res.parsed.patternVersion).toBe(1);
    expect(parse(body, '+989121234567')).toEqual({ ok: false, reason: 'NO_PATTERN_MATCHED' });
    expect(validatePatternSafety(GENERIC_BANK_PATTERN.regex).ok).toBe(true);
  });

  describe('real Mellat and Maskan SMS', () => {
    const LRM = '\u200E';
    const maskan = (line: string) =>
      `${line}\nحساب:710000000022\nمانده:2,412,631\n0930-14:51`;

    it.each([
      ['Bank Mellat', 'حساب9800000015\nواریز100,000,000\nمانده174,020,540\n05/10/01-19:01', 'mellat', 100_000_000],
      ['Bank Maskan', maskan(`انتقال اينترنت:${LRM}+2,007,160${LRM}`), 'maskan', 2_007_160],
      ['Bank Maskan', maskan('انتقال اينترنت:+2,007,160'), 'maskan', 2_007_160],
    ])('%s deposit is read in Rial', (sender, body, bankCode, amountRial) => {
      const res = parse(body, sender);
      expect(res).toMatchObject({ ok: true, parsed: { bankCode, amountRial, amountUnit: 'rial' } });
    });

    it.each([
      ['Bank Mellat', 'حساب9800000015\nبرداشت16,950,000\nمانده152,015,540\n05/10/01-20:35'],
      ['Bank Maskan', maskan(`خريد اينترنت:${LRM}-4,500,000${LRM}`)],
      ['Bank Maskan', maskan(`انتقال اينترنت:${LRM}-2,007,160${LRM}`)],
      ['Bank Maskan', maskan(`انتقال:${LRM}-9,000,000${LRM}`)],
    ])('%s withdrawal is never a deposit', (sender, body) => {
      expect(parse(body, sender)).toEqual({ ok: false, reason: 'DEBIT_OR_NON_CREDIT_MESSAGE' });
    });

    it('returned money ("+") does not undo a paid order', () => {
      expect(isReversalMessage(maskan(`برگشت انتقال:${LRM}+2,007,160${LRM}`))).toBe(false);
      expect(isReversalMessage(maskan(`برگشت انتقال:${LRM}-2,007,160${LRM}`))).toBe(true);
    });
  });

  describe('Blu app notifications (amount before the caption)', () => {
    const fromBlu = (body: string) =>
      parseBankMessage({
        body,
        sender: '0|com.samanpr.blu|1432267905|null|10332',
        packageName: 'com.samanpr.blu',
        patterns: catalogPatterns,
        senders: catalogSenders,
      });
    const deposit = (line: string) =>
      `بلو\nواریز پول\n${line}\nموجودی: 98,765,430 ریال\n12:34\n1405.09.30`;

    it.each([
      ['علی عزیز،12,345,670 ریال به حساب شما نشست.', 12345670],
      ['علی عزیز،۵۰۰,۱۲۰ ریال به حساب شما نشست.', 500120],
      ['علی عزیز، 50,012 تومان به حساب شما نشست.', 500120],
      ['علی عزیز،5120 ریال به حساب شما نشست.', 5120],
    ])('reads %s', (line, amountRial) => {
      const res = fromBlu(deposit(line));
      expect(res.ok, res.ok ? '' : res.reason).toBe(true);
      expect(res.ok && res.parsed).toMatchObject({ amountRial, bankCode: 'blubank' });
    });

    it.each([
      'بلو\nعلی عزیز خوش آمدید.\n12:34:56\n1405.09.30',
      'بلو\nبرداشت پول\nعلی عزیز،50,000 ریال از حساب شما برداشت شد.\nموجودی: 98,765,430 ریال',
      'بلو\nعلی عزیز،50,000 ریال به حساب رضا نشست.\nموجودی: 98,765,430 ریال',
      'بلو\nواریز پول\nعلی عزیز،50,000 به حساب شما نشست.',
      'بلو\nواریز ناموفق\nعلی عزیز،50,000 ریال به حساب شما نشست.',
    ])('does not credit %j', (body) => {
      expect(fromBlu(body).ok).toBe(false);
    });

    it('is not used for an app that is not a known bank', () => {
      const body = deposit('علی عزیز،12,345,670 ریال به حساب شما نشست.');
      const res = parseBankMessage({
        body,
        sender: '0|com.example.chat|1|null|1',
        packageName: 'com.example.chat',
        patterns: catalogPatterns,
        senders: catalogSenders,
      });
      expect(res.ok).toBe(false);
    });

    it('stays fast on hostile text', () => {
      expect(validatePatternSafety(AMOUNT_FIRST_BANK_PATTERN.regex).ok).toBe(true);
      const started = Date.now();
      fromBlu('1,234'.repeat(400));
      fromBlu('1234 ریال به حساب '.repeat(120));
      expect(Date.now() - started).toBeLessThan(500);
    });
  });

  it('does not credit unsigned or outgoing compact SMS', () => {
    expect(parse('انتقال:1,000,000\nمانده:5,000,000', 'TejaratBank').ok).toBe(false);
    expect(parse('انتقال:1,000,000-\nمانده:5,000,000', 'TejaratBank')).toEqual({
      ok: false,
      reason: 'DEBIT_OR_NON_CREDIT_MESSAGE',
    });
  });

  it.each([
    ['کد تایید: 5521\nواریز 500,000', 'OTP_MESSAGE'],
    ['واریز 500,000 مسدود', 'PENDING_OR_BLOCKED_MESSAGE'],
  ])('surfaces the do-not-credit reason for %s', (body, reason) => {
    expect(parse(body, 'BankMelli')).toEqual({ ok: false, reason });
  });

  it('sets the transaction kind on a successful parse', () => {
    const res = parse('بانک ملی ایران\nواریز پایا\nمبلغ: 500,000 ریال', 'BankMelli');
    expect(res.ok && res.parsed.transactionKind).toBe('interbank_transfer');
  });

  it('does not treat pending money or "وارد شد" as a reversal', () => {
    expect(isReversalMessage('واریز 500,000 مسدود شد')).toBe(false);
    expect(isReversalMessage('واریز 500,000 در انتظار')).toBe(false);
    expect(isReversalMessage('مبلغ 500,000 به حساب شما وارد شد')).toBe(false);
    expect(isReversalMessage('واریز 500,000 رد شد')).toBe(true);
    expect(isReversalMessage('واریز ناموفق 500,000')).toBe(true);
  });

  it('labels a compact SMS with the bank of its sender, not of the pattern that matched', () => {
    const body = 'حساب9854948015\nواریز2,006,430\nمانده79,114,492';
    const res = parse(body, 'BankSepah');
    expect(res.ok && res.parsed.bankCode).toBe('sepah');

    const reversal = extractReversalDetails({
      sender: 'BankSepah',
      body: `${body}\nبرگشت`,
      patterns: catalogPatterns,
      senders: catalogSenders,
    });
    expect(reversal.ok && reversal.bankCode).toBe('sepah');
  });

  it('can claw back a compact reversal of a bank that has no matching stored pattern', () => {
    const reversal = extractReversalDetails({
      sender: 'TejaratBank',
      body: 'انتقال:1,000,000\nبرگشت',
      patterns: catalogPatterns,
      senders: catalogSenders,
    });
    expect(reversal.ok && reversal.amountRial).toBe(1000000);
  });
});

describe('regexes stored before the catalog was improved', () => {
  const stored: BankPatternCandidate = {
    id: '00000000-0000-0000-0000-000000000077',
    bankCode: 'melli',
    priority: 10,
    regex:
      '^(?=[\\s\\S]*?بانک\\s*ملی)(?=[\\s\\S]*?(?:مبلغ|واریز)\\s*[:\\s\\+]*(\\d(?:[,٬، \\t]?\\d)*)\\s*(ریال|تومان|تومن)?)',
    fields: { amountGroup: 1, unitGroup: 2, amountUnit: 'rial', creditKeywords: ['واریز'] },
    version: 1,
  };
  const query = { sender: 'BankMelli', patterns: [stored], senders: [{ bankCode: 'melli', sender: 'BankMelli' }] };

  it('reads the unit that follows a signed amount', () => {
    const res = parseBankMessage({ ...query, body: 'بانک ملی\nواریز: 100,000+ تومان' });
    expect(res).toMatchObject({ ok: true, parsed: { amountRial: 1_000_000, amountUnit: 'toman' } });
  });

  it('skips a leading date instead of rejecting the deposit', () => {
    const body = 'بانک ملی\nواریز\n1405/10/01-14:20\nمبلغ: 2,006,430 ریال';
    expect(parseBankMessage({ ...query, body })).toMatchObject({
      ok: true,
      parsed: { amountRial: 2_006_430, bankCode: 'melli' },
    });
    expect(parseBankMessage({ ...query, sender: 'Shop', body })).toEqual({
      ok: false,
      reason: 'AMOUNT_LOOKS_LIKE_DATE',
    });
  });
});
