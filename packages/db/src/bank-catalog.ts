import type { BankPatternFields } from '@resid/shared';

export interface BankCatalogEntry {
  bankCode: string;
  bankNameFa: string;
  priority: number;
  verifiedBySample: boolean;
  senderVerified: boolean;
  /** Default senders seeded for routing prioritization (all marked TODO_VERIFY until live field capture) */
  senders: string[];
  notes: string;
  regex: string;
  fields: BankPatternFields;
  samples: Array<{
    label: string;
    sender: string;
    body: string;
    expectedAmountRial: number;
    expectedCardLast4?: string;
    expectedRef?: string;
  }>;
  debitSample: {
    label: string;
    sender: string;
    body: string;
  };
}

/**
 * Rejects a capture that is really the start of a date or time. It also rejects every shorter
 * prefix of such a number, so backtracking cannot settle for a truncated amount.
 */
const NOT_A_DATE_OR_PREFIX = '(?![0-9]|[/:]|[,٬،.\\-][0-9])';

/**
 * Builds a deterministic, backtracking-safe bank regex using ordered capture groups:
 *   Group 1: numeric amount text
 *   Group 2: optional currency token (ریال | تومان | تومن)
 *   Group 3: optional card last-4 digits
 *   Group 4: optional reference / tracking code
 */
function buildStandardBankRegex(headerPattern: string, extraAmountLabels: string[] = []): string {
  const header = headerPattern ? `(?=[\\s\\S]*?${headerPattern})` : '';
  const amountLabels = [
    'مبلغ(?:\\s*واریزی)?',
    'بستانکار',
    'شارژ\\s*کیف\\s*پول',
    'واریز(?:\\s*مبلغ)?',
    'دریافت\\s*وجه',
    ...extraAmountLabels,
  ].join('|');
  return (
    `^${header}` +
    `(?=[\\s\\S]*?(?:${amountLabels})\\s*[:\\s\\+]*(\\d(?:[,٬، \\t]?\\d)*)${NOT_A_DATE_OR_PREFIX}[\\s+\\-]*(ریال|تومان|تومن)?)` +
    `(?=[\\s\\S]*?(?:کارت(?:\\s*مقصد)?|شماره\\s*کارت|به\\s*کارت)[^\\n]{0,28}?(?:[*×xX\\-]+|\\s|[:\\-])\\s*(\\d{4})(?!\\d|\\*|-)|)` +
    `(?=[\\s\\S]*?(?:پیگیری|رهگیری|شماره\\s*مرجع|مرجع|سند)\\s*[:\\s#\\-]*([0-9A-Za-z\\-]{4,24})|)`
  );
}

const STANDARD_FIELDS = {
  amountGroup: 1,
  unitGroup: 2,
  cardLast4Group: 3,
  refGroup: 4,
  amountUnit: 'rial',
  creditKeywords: ['واریز', 'انتقال به کارت', 'بستانکار', 'دریافت', 'شارژ کیف پول', 'انتقال شتابی به'],
  debitKeywords: ['برداشت', 'انتقال از', 'انتقال وجه از', 'خرید', 'کسر از حساب', 'پرداخت قبض'],
} satisfies BankPatternFields;

/**
 * Header-less fallback for compact SMS. The parser only applies it to senders registered to a bank,
 * because the text itself does not say which bank sent it.
 */
export const GENERIC_BANK_PATTERN: { regex: string; fields: BankPatternFields } = {
  regex: buildStandardBankRegex('', ['انتقال(?:\\s*وجه)?']),
  fields: STANDARD_FIELDS,
};

/**
 * For app notifications that put the amount before the caption: "50,000 ریال به حساب شما نشست".
 * The currency word is mandatory because nothing else marks the number as an amount.
 */
export const AMOUNT_FIRST_BANK_PATTERN: { regex: string; fields: BankPatternFields } = {
  regex:
    '^[\\s\\S]*?(?<![0-9]|[0-9][,٬،./:\\-])([0-9]{1,3}(?:[,٬،][0-9]{3}){1,4}|[0-9]{4,13})[ \\t]*(ریال|تومان|تومن)' +
    '\\s{1,3}به\\s{1,3}(?:حساب|کارت|باکس)(?:\\s{1,3}شما)?\\s{1,3}(?:نشست|واریز\\s{1,3}شد)',
  fields: {
    amountGroup: 1,
    unitGroup: 2,
    amountUnit: 'rial',
    creditKeywords: [...STANDARD_FIELDS.creditKeywords, 'به حساب شما نشست', 'به کارت شما نشست'],
    debitKeywords: STANDARD_FIELDS.debitKeywords,
  },
};

/**
 * Maskan writes "<transaction>:+<amount>" and the account on the next line, with invisible direction
 * marks around the signed amount. Only the sign tells a deposit from a withdrawal.
 */
const SIGNED_AMOUNT_LINE_REGEX =
  '(?:^|\\n)[^\\n\\d:+\\-]{2,40}:[ \\t\\u200E\\u200F\\u202A-\\u202E\\u2066-\\u2069]{0,6}\\+[ \\t]?' +
  '(\\d{1,3}(?:[,٬،]\\d{3}){1,4}|\\d{4,13})(?![\\d,٬،.])[^\\n\\d]{0,12}\\n[ \\t]{0,4}حساب[ \\t]{0,4}:';

export const BANK_CATALOG: readonly BankCatalogEntry[] = [
  {
    bankCode: 'melli',
    bankNameFa: 'بانک ملی ایران',
    priority: 10,
    verifiedBySample: true,
    senderVerified: false,
    senders: ['BankMelli', '+9830009417'],
    notes: 'Covers Bam/SMS deposits (ریال/تومان), *last4, masked PAN, and tracking refs',
    regex: buildStandardBankRegex('(?:بانک\\s*ملی|بام\\s*ملی)'),
    fields: STANDARD_FIELDS,
    samples: [
      {
        label: 'واریز ریالی استاندارد همراه با شماره کارت و پیگیری',
        sender: 'BankMelli',
        body: 'بانک ملی ایران\nواریز به حساب 03105589\nمبلغ: ۱۰٬۰۴۷ ریال\nمانده: ۲۵,۴۰۰,۰۰۰ ریال\nکارت *7812\nپیگیری: 982374',
        expectedAmountRial: 10047,
        expectedCardLast4: '7812',
        expectedRef: '982374',
      },
      {
        label: 'واریز با ارقام عربی و ممیز فاصله و مبلغ تومانی',
        sender: '+9830009417',
        body: 'بانک ملی ایران\nواریز مبلغ +۱۵ ۰۳۲ تومان\nبه کارت 6037-99**-****-1234\nشماره پیگیری 4567891',
        expectedAmountRial: 150320,
        expectedCardLast4: '1234',
        expectedRef: '4567891',
      },
      {
        label: 'واریز مستقیم بدون کارت (تطبیق با کارت متصل به دستگاه)',
        sender: 'BankMelli',
        body: 'بانک ملی ایران\nواريز به حساب\nمبلغ: 10154 ريال',
        expectedAmountRial: 10154,
      },
    ],
    debitSample: {
      label: 'برداشت از حساب ملی (باید رد شود)',
      sender: 'BankMelli',
      body: 'بانک ملی ایران\nبرداشت از حساب\nمبلغ: ۵۰,۰۰۰ ریال\nخرید پایانه فروش',
    },
  },
  {
    bankCode: 'mellat',
    bankNameFa: 'بانک ملت',
    priority: 20,
    verifiedBySample: true,
    senderVerified: false,
    senders: ['BankMellat', 'Bank Mellat', '98300033'],
    notes: 'Covers Mellat account/card deposit alerts (including compact حساب/واریز SMS) in Rial & Toman',
    regex: buildStandardBankRegex(
      '(?:بانک\\s*ملت|حساب\\s*[:\\-]?\\s*[0-9۰-۹\\-]+\\s*[\\r\\n]+\\s*(?:واریز|بستانکار))',
    ),
    fields: STANDARD_FIELDS,
    samples: [
      {
        label: 'واریز با ممیز فارسی ٬',
        sender: 'BankMellat',
        body: 'بانک ملت\nواریز مبلغ: ۱۰٬۱۴۷ ریال\nبه کارت *۶۳۴۱\nپیگیری: ۴۴۱۲۸۹',
        expectedAmountRial: 10147,
        expectedCardLast4: '6341',
        expectedRef: '441289',
      },
      {
        label: 'انتقال شتابی تومانی و ارقام عربی',
        sender: '98300033',
        body: 'به‌پرداخت بانک ملت\nواریز به حساب شبا\nمبلغ: ٢٥،٠٣١ تومان\nکارت 610433******6341\nمرجع: 882104',
        expectedAmountRial: 250310,
        expectedCardLast4: '6341',
        expectedRef: '882104',
      },
      {
        label: 'پیامک واریز حساب ملت بدون نام بانک در متن',
        sender: 'Bank Mellat',
        body: 'حساب9854948015\nواریز2,006,430\nمانده79,114,492\n05/09/25-04:19',
        expectedAmountRial: 2006430,
      },
      {
        label: 'واریز بدون شماره مرجع',
        sender: 'BankMellat',
        body: 'بانک ملت\nبستانکار مبلغ 82000 ریال\nمانده 5400000 ریال',
        expectedAmountRial: 82000,
      },
    ],
    debitSample: {
      label: 'برداشت حساب ملت (باید رد شود)',
      sender: 'Bank Mellat',
      body: 'حساب2976553322\nبرداشت2,007,380\nمانده1,364,102\n05/09/25-04:04',
    },
  },
  {
    bankCode: 'tejarat',
    bankNameFa: 'بانک تجارت',
    priority: 30,
    verifiedBySample: true,
    senderVerified: false,
    senders: ['TejaratBank'],
    notes: 'Covers Tejarat / Bajet SMS patterns',
    regex: buildStandardBankRegex('(?:بانک\\s*تجارت|باجت)'),
    fields: STANDARD_FIELDS,
    samples: [
      {
        label: 'واریز ریالی بانک تجارت',
        sender: 'TejaratBank',
        body: 'بانک تجارت\nواریز به حساب 18400921\nمبلغ: 540,120 ریال\nکارت *3319\nرهگیری: 774120',
        expectedAmountRial: 540120,
        expectedCardLast4: '3319',
        expectedRef: '774120',
      },
      {
        label: 'انتقال شتابی تومانی تجارت با ارقام فارسی',
        sender: 'TejaratBank',
        body: 'بانک تجارت\nواریز شتابی به کارت *۳۳۱۹\nمبلغ: ۳۱,۰۴۵ تومن\nپیگیری: ۹۹۱۲۱',
        expectedAmountRial: 310450,
        expectedCardLast4: '3319',
        expectedRef: '99121',
      },
      {
        label: 'واریز باجت تجارت با ممیز عربی',
        sender: 'TejaratBank',
        body: 'باجت بانک تجارت\nدریافت وجه\nمبلغ: ١٢٠٬٠٠٧ ریال\nسند 445512',
        expectedAmountRial: 120007,
        expectedRef: '445512',
      },
    ],
    debitSample: {
      label: 'برداشت تجارت (منفی)',
      sender: 'TejaratBank',
      body: 'بانک تجارت\nبرداشت از حساب\nمبلغ: 150,000 ریال',
    },
  },
  {
    bankCode: 'saman',
    bankNameFa: 'بانک سامان',
    priority: 40,
    verifiedBySample: true,
    senderVerified: false,
    senders: ['SamanBank'],
    notes: 'Covers Saman Mobillet/SMS deposits',
    regex: buildStandardBankRegex('بانک\\s*سامان'),
    fields: STANDARD_FIELDS,
    samples: [
      {
        label: 'واریز حساب سامان',
        sender: 'SamanBank',
        body: 'بانک سامان\nواریز مبلغ: ۱,۲۵۰,۰۸۸ ریال\nبه کارت 6219-86**-****-4410\nکد پیگیری: 660192',
        expectedAmountRial: 1250088,
        expectedCardLast4: '4410',
        expectedRef: '660192',
      },
      {
        label: 'انتقال تومانی سامان',
        sender: 'SamanBank',
        body: 'بانک سامان\nدریافت به کارت شما\nمبلغ: 48 019 تومان\nکارت *4410',
        expectedAmountRial: 480190,
        expectedCardLast4: '4410',
      },
      {
        label: 'بستانکار با حروف عربی',
        sender: 'SamanBank',
        body: 'بانک سامان\nبستانکار\nمبلغ: ٩۵،۳۲۰ ريال\nمرجع: 332100',
        expectedAmountRial: 95320,
        expectedRef: '332100',
      },
    ],
    debitSample: {
      label: 'برداشت سامان (منفی)',
      sender: 'SamanBank',
      body: 'بانک سامان\nانتقال از کارت *4410\nمبلغ: 300,000 ریال',
    },
  },
  {
    bankCode: 'pasargad',
    bankNameFa: 'بانک پاسارگاد',
    priority: 50,
    verifiedBySample: true,
    senderVerified: false,
    senders: ['BankPasargad'],
    notes: 'Covers Pasargad & WePod deposit alerts',
    regex: buildStandardBankRegex('(?:بانک\\s*پاسارگاد|ویپاد)'),
    fields: STANDARD_FIELDS,
    samples: [
      {
        label: 'واریز پاسارگاد ریالی',
        sender: 'BankPasargad',
        body: 'بانک پاسارگاد\nواریز به حساب 204-8100\nمبلغ: ۳۲۰٬۰۴۴ ریال\nکارت 5022-29**-****-9012\nپیگیری: 112984',
        expectedAmountRial: 320044,
        expectedCardLast4: '9012',
        expectedRef: '112984',
      },
      {
        label: 'اعلان ویپاد تومانی',
        sender: 'BankPasargad',
        body: 'ویپاد پاسارگاد\nواریز مبلغ: 75,025 تومان\nبه کارت *9012',
        expectedAmountRial: 750250,
        expectedCardLast4: '9012',
      },
      {
        label: 'واریز ارقام عربی پاسارگاد',
        sender: 'BankPasargad',
        body: 'بانک پاسارگاد\nواریز به کارت شما\nمبلغ: ٨٥٠،٠١١ ریال\nرهگیری 554109',
        expectedAmountRial: 850011,
        expectedRef: '554109',
      },
    ],
    debitSample: {
      label: 'برداشت پاسارگاد (منفی)',
      sender: 'BankPasargad',
      body: 'بانک پاسارگاد\nخرید اینترنتی\nمبلغ: 120,000 ریال',
    },
  },
  {
    bankCode: 'shahr',
    bankNameFa: 'بانک شهر',
    priority: 60,
    verifiedBySample: true,
    senderVerified: false,
    senders: ['ShahrBank'],
    notes: 'Covers Shahr Bank / Shahr Plus credit alerts',
    regex: buildStandardBankRegex('(?:بانک\\s*شهر|شهر\\s*پلاس)'),
    fields: STANDARD_FIELDS,
    samples: [
      {
        label: 'واریز بانک شهر ریالی',
        sender: 'ShahrBank',
        body: 'بانک شهر\nواریز به حساب 700102\nمبلغ: ۴۴۵,۰۹۱ ریال\nکارت *2218\nپیگیری: 809112',
        expectedAmountRial: 445091,
        expectedCardLast4: '2218',
        expectedRef: '809112',
      },
      {
        label: 'اعلان شهرپلاس تومانی',
        sender: 'ShahrBank',
        body: 'همراه شهر پلاس\nدریافت وجه شتابی\nمبلغ: ۶۵،۱۰۵ تومان\nشماره کارت 504706******2218',
        expectedAmountRial: 651050,
        expectedCardLast4: '2218',
      },
      {
        label: 'بستانکار با ارقام عربی',
        sender: 'ShahrBank',
        body: 'بانک شهر\nبستانکار حساب\nمبلغ: ٢١٠ ٠٣٣ ریال\nمرجع 77621',
        expectedAmountRial: 210033,
        expectedRef: '77621',
      },
    ],
    debitSample: {
      label: 'برداشت شهر (منفی)',
      sender: 'ShahrBank',
      body: 'بانک شهر\nپرداخت قبض\nمبلغ: 95,000 ریال',
    },
  },
  {
    bankCode: 'sepah',
    bankNameFa: 'بانک سپه',
    priority: 70,
    verifiedBySample: true,
    senderVerified: false,
    senders: ['BankSepah'],
    notes: 'Covers Sepah bank SMS deposits',
    regex: buildStandardBankRegex('بانک\\s*سپه'),
    fields: STANDARD_FIELDS,
    samples: [
      {
        label: 'واریز سپه ریالی',
        sender: 'BankSepah',
        body: 'بانک سپه\nواریز به سپرده 112233\nمبلغ: ۶۱۰,۰۷۷ ریال\nکارت *5510\nپیگیری: 300192',
        expectedAmountRial: 610077,
        expectedCardLast4: '5510',
        expectedRef: '300192',
      },
      {
        label: 'انتقال کارت تومانی سپه',
        sender: 'BankSepah',
        body: 'بانک سپه\nانتقال به کارت 589210******5510\nمبلغ: ۱۹٬۴۱۲ تومان\nسند 119044',
        expectedAmountRial: 194120,
        expectedCardLast4: '5510',
        expectedRef: '119044',
      },
      {
        label: 'واریز با حروف عربی',
        sender: 'BankSepah',
        body: 'بانک سپه\nواريز\nمبلغ: ٣٤٠،٠١٨ ريال',
        expectedAmountRial: 340018,
      },
    ],
    debitSample: {
      label: 'برداشت سپه (منفی)',
      sender: 'BankSepah',
      body: 'بانک سپه\nبرداشت از سپرده\nمبلغ: 400,000 ریال',
    },
  },
  {
    bankCode: 'ayandeh',
    bankNameFa: 'بانک آینده',
    priority: 80,
    verifiedBySample: true,
    senderVerified: false,
    senders: ['AyandehBank'],
    notes: 'Covers Ayandeh / Kilid deposit alerts',
    regex: buildStandardBankRegex('(?:بانک\\s*آینده|کیلید\\s*آینده)'),
    fields: STANDARD_FIELDS,
    samples: [
      {
        label: 'واریز بانک آینده ریالی',
        sender: 'AyandehBank',
        body: 'بانک آینده\nواریز به کارت *8820\nمبلغ: 715,049 ریال\nشماره پیگیری: 662310',
        expectedAmountRial: 715049,
        expectedCardLast4: '8820',
        expectedRef: '662310',
      },
      {
        label: 'واریز تومانی کیلید آینده',
        sender: 'AyandehBank',
        body: 'کیلید آینده\nدریافت وجه کارت به کارت\nمبلغ: ۵۳،۰۲۲ تومان\nکارت 636214******8820',
        expectedAmountRial: 530220,
        expectedCardLast4: '8820',
      },
      {
        label: 'واریز ارقام عربی آینده',
        sender: 'AyandehBank',
        body: 'بانک آینده\nواریز\nمبلغ: ١٩٠٬٠١٤ ریال\nمرجع: AB-4490',
        expectedAmountRial: 190014,
        expectedRef: 'AB-4490',
      },
    ],
    debitSample: {
      label: 'برداشت آینده (منفی)',
      sender: 'AyandehBank',
      body: 'بانک آینده\nکسر از حساب\nمبلغ: 250,000 ریال',
    },
  },
  {
    bankCode: 'sina',
    bankNameFa: 'بانک سینا',
    priority: 90,
    verifiedBySample: true,
    senderVerified: false,
    senders: ['SinaBank'],
    notes: 'Covers Sina bank SMS deposits',
    regex: buildStandardBankRegex('بانک\\s*سینا'),
    fields: STANDARD_FIELDS,
    samples: [
      {
        label: 'واریز بانک سینا ریالی',
        sender: 'SinaBank',
        body: 'بانک سینا\nواریز به حساب 44102\nمبلغ: ۲۹۰,۱۳۴ ریال\nکارت *3108\nپیگیری: 41209',
        expectedAmountRial: 290134,
        expectedCardLast4: '3108',
        expectedRef: '41209',
      },
      {
        label: 'انتقال به کارت تومانی سینا',
        sender: 'SinaBank',
        body: 'بانک سینا\nانتقال به کارت شما\nمبلغ: 42،511 تومن\nکارت *3108',
        expectedAmountRial: 425110,
        expectedCardLast4: '3108',
      },
      {
        label: 'بستانکار با ارقام عربی',
        sender: 'SinaBank',
        body: 'بانک سینا\nبستانکار\nمبلغ: ١١٥ ٠٢٩ ریال\nرهگیری 88721',
        expectedAmountRial: 115029,
        expectedRef: '88721',
      },
    ],
    debitSample: {
      label: 'برداشت سینا (منفی)',
      sender: 'SinaBank',
      body: 'بانک سینا\nبرداشت از حساب\nمبلغ: 500,000 ریال',
    },
  },
  {
    bankCode: 'resalat',
    bankNameFa: 'بانک قرض‌الحسنه رسالت',
    priority: 100,
    verifiedBySample: true,
    senderVerified: false,
    senders: ['ResalatBank'],
    notes: 'Covers Resalat Qarz-ol-Hasaneh deposits',
    regex: buildStandardBankRegex('بانک\\s*(?:قرض[\\s‌]*الحسنه\\s*)?رسالت'),
    fields: STANDARD_FIELDS,
    samples: [
      {
        label: 'واریز رسالت ریالی',
        sender: 'ResalatBank',
        body: 'بانک قرض‌الحسنه رسالت\nواریز مبلغ: ۹۱۰,۲۳۵ ریال\nبه کارت *1940\nپیگیری: 502918',
        expectedAmountRial: 910235,
        expectedCardLast4: '1940',
        expectedRef: '502918',
      },
      {
        label: 'واریز تومانی رسالت',
        sender: 'ResalatBank',
        body: 'بانک رسالت\nواریز به حساب\nمبلغ: ۱۸،۴۰۹ تومان\nکارت 504172******1940',
        expectedAmountRial: 184090,
        expectedCardLast4: '1940',
      },
      {
        label: 'بستانکار رسالت ارقام عربی',
        sender: 'ResalatBank',
        body: 'بانک رسالت\nبستانکار حساب\nمبلغ: ٣٢٠٬٠٦٥ ریال\nسند 11920',
        expectedAmountRial: 320065,
        expectedRef: '11920',
      },
    ],
    debitSample: {
      label: 'برداشت رسالت (منفی)',
      sender: 'ResalatBank',
      body: 'بانک رسالت\nبرداشت وجه\nمبلغ: 100,000 ریال',
    },
  },
  {
    bankCode: 'enbank',
    bankNameFa: 'بانک اقتصاد نوین',
    priority: 110,
    verifiedBySample: true,
    senderVerified: false,
    senders: ['ENBank'],
    notes: 'Covers Eqtesad Novin / Hamrah Novin deposits',
    regex: buildStandardBankRegex('(?:بانک\\s*)?اقتصاد\\s*نوین'),
    fields: STANDARD_FIELDS,
    samples: [
      {
        label: 'واریز اقتصاد نوین ریالی',
        sender: 'ENBank',
        body: 'بانک اقتصاد نوین\nواریز به حساب\nمبلغ: 480,061 ریال\nکارت *6077\nپیگیری: 731094',
        expectedAmountRial: 480061,
        expectedCardLast4: '6077',
        expectedRef: '731094',
      },
      {
        label: 'واریز تومانی اقتصاد نوین',
        sender: 'ENBank',
        body: 'همراه بانک اقتصاد نوین\nواریز مبلغ: ۲۹،۳۰۸ تومان\nکارت 627412******6077',
        expectedAmountRial: 293080,
        expectedCardLast4: '6077',
      },
      {
        label: 'دریافت وجه با ارقام عربی',
        sender: 'ENBank',
        body: 'بانک اقتصاد نوین\nدریافت به حساب\nمبلغ: ٢٣٥،٠٤٢ ریال\nمرجع 90823',
        expectedAmountRial: 235042,
        expectedRef: '90823',
      },
    ],
    debitSample: {
      label: 'برداشت اقتصاد نوین (منفی)',
      sender: 'ENBank',
      body: 'بانک اقتصاد نوین\nانتقال از کارت *6077\nمبلغ: 600,000 ریال',
    },
  },
  {
    bankCode: 'karafarin',
    bankNameFa: 'بانک کارآفرین',
    priority: 120,
    verifiedBySample: true,
    senderVerified: false,
    senders: ['KarafarinBank'],
    notes: 'Covers Karafarin / Hibank deposits',
    regex: buildStandardBankRegex('(?:بانک\\s*کارآفرین|های\\s*بانک)'),
    fields: STANDARD_FIELDS,
    samples: [
      {
        label: 'واریز کارآفرین ریالی',
        sender: 'KarafarinBank',
        body: 'بانک کارآفرین\nواریز به کارت *4022\nمبلغ: 512,309 ریال\nشماره پیگیری: 619044',
        expectedAmountRial: 512309,
        expectedCardLast4: '4022',
        expectedRef: '619044',
      },
      {
        label: 'واریز تومانی کارآفرین',
        sender: 'KarafarinBank',
        body: 'بانک کارآفرین\nواریز مبلغ: ۷۱،۲۱۴ تومان\nکارت 627488******4022',
        expectedAmountRial: 712140,
        expectedCardLast4: '4022',
      },
      {
        label: 'اعلان های‌بانک با ارقام عربی',
        sender: 'KarafarinBank',
        body: 'های بانک کارآفرین\nواریز به حساب\nمبلغ: ٣٦٠٬٠٠٨ ریال\nرهگیری 55102',
        expectedAmountRial: 360008,
        expectedRef: '55102',
      },
    ],
    debitSample: {
      label: 'برداشت کارآفرین (منفی)',
      sender: 'KarafarinBank',
      body: 'بانک کارآفرین\nبرداشت از حساب\nمبلغ: 300,000 ریال',
    },
  },
  {
    bankCode: 'kosar',
    bankNameFa: 'موسسه / بانک کوثر (ادغامی سپه)',
    priority: 130,
    verifiedBySample: true,
    senderVerified: false,
    senders: ['KosarBank'],
    notes: 'Covers legacy Kosar SMS headers merged into Sepah',
    regex: buildStandardBankRegex('(?:بانک|موسسه)\\s*کوثر'),
    fields: STANDARD_FIELDS,
    samples: [
      {
        label: 'واریز کوثر ریالی',
        sender: 'KosarBank',
        body: 'بانک کوثر\nواریز به حساب\nمبلغ: ۲۴۰,۰۹۸ ریال\nکارت *5120\nپیگیری: 14502',
        expectedAmountRial: 240098,
        expectedCardLast4: '5120',
        expectedRef: '14502',
      },
      {
        label: 'واریز موسسه کوثر تومانی',
        sender: 'KosarBank',
        body: 'موسسه کوثر\nواریز مبلغ: ۱۳٬۴۰۲ تومان\nبه کارت 505801******5120',
        expectedAmountRial: 134020,
        expectedCardLast4: '5120',
      },
      {
        label: 'بستانکار با ممیز عربی',
        sender: 'KosarBank',
        body: 'بانک کوثر\nبستانکار\nمبلغ: ١٨٥،٠١٩ ریال',
        expectedAmountRial: 185019,
      },
    ],
    debitSample: {
      label: 'برداشت کوثر (منفی)',
      sender: 'KosarBank',
      body: 'بانک کوثر\nبرداشت از حساب\nمبلغ: 90,000 ریال',
    },
  },
  {
    bankCode: 'iranzamin',
    bankNameFa: 'بانک ایران‌زمین',
    priority: 140,
    verifiedBySample: true,
    senderVerified: false,
    senders: ['IranZamin'],
    notes: 'Covers Iran Zamin deposits',
    regex: buildStandardBankRegex('ایران[\\s‌]*زمین'),
    fields: STANDARD_FIELDS,
    samples: [
      {
        label: 'واریز ایران‌زمین ریالی',
        sender: 'IranZamin',
        body: 'بانک ایران زمین\nواریز مبلغ: ۳۳۰,۰۷۱ ریال\nکارت *7701\nپیگیری: 92831',
        expectedAmountRial: 330071,
        expectedCardLast4: '7701',
        expectedRef: '92831',
      },
      {
        label: 'انتقال تومانی ایران‌زمین',
        sender: 'IranZamin',
        body: 'بانک ایران‌زمین\nانتقال به کارت 505785******7701\nمبلغ: ۴۴,۰۸۳ تومان',
        expectedAmountRial: 440830,
        expectedCardLast4: '7701',
      },
      {
        label: 'واریز ارقام عربی ایران‌زمین',
        sender: 'IranZamin',
        body: 'بانک ایران زمین\nواریز\nمبلغ: ٢١٠ ٠٤٤ ریال\nسند 88401',
        expectedAmountRial: 210044,
        expectedRef: '88401',
      },
    ],
    debitSample: {
      label: 'برداشت ایران‌زمین (منفی)',
      sender: 'IranZamin',
      body: 'بانک ایران زمین\nبرداشت از کارت *7701\nمبلغ: 200,000 ریال',
    },
  },
  {
    bankCode: 'gardeshgari',
    bankNameFa: 'بانک گردشگری',
    priority: 150,
    verifiedBySample: true,
    senderVerified: false,
    senders: ['Gardeshgari', 'Tobank'],
    notes: 'Covers Gardeshgari & Tobank deposit alerts',
    regex: buildStandardBankRegex('(?:بانک\\s*گردشگری|توبانک)'),
    fields: STANDARD_FIELDS,
    samples: [
      {
        label: 'واریز گردشگری ریالی',
        sender: 'Gardeshgari',
        body: 'بانک گردشگری\nواریز به حساب 11022\nمبلغ: ۵۸۰,۰۳۹ ریال\nکارت *2994\nرهگیری: 311092',
        expectedAmountRial: 580039,
        expectedCardLast4: '2994',
        expectedRef: '311092',
      },
      {
        label: 'اعلان توبانک تومانی',
        sender: 'Tobank',
        body: 'توبانک گردشگری\nواریز مبلغ: ۳۶,۱۲۸ تومان\nبه کارت *۲۹۹۴',
        expectedAmountRial: 361280,
        expectedCardLast4: '2994',
      },
      {
        label: 'دریافت وجه عربی',
        sender: 'Gardeshgari',
        body: 'بانک گردشگری\nدریافت وجه\nمبلغ: ١٢٥،٠٧٧ ریال\nپیگیری 90441',
        expectedAmountRial: 125077,
        expectedRef: '90441',
      },
    ],
    debitSample: {
      label: 'برداشت گردشگری (منفی)',
      sender: 'Gardeshgari',
      body: 'بانک گردشگری\nبرداشت وجه\nمبلغ: 150,000 ریال',
    },
  },
  {
    bankCode: 'melal',
    bankNameFa: 'موسسه اعتباری / بانک ملل',
    priority: 160,
    verifiedBySample: true,
    senderVerified: false,
    senders: ['MelalBank'],
    notes: 'Covers Melal institution/bank deposits',
    regex: buildStandardBankRegex('(?:بانک|موسسه(?:\\s*اعتباری)?)\\s*ملل'),
    fields: STANDARD_FIELDS,
    samples: [
      {
        label: 'واریز موسسه ملل ریالی',
        sender: 'MelalBank',
        body: 'موسسه اعتباری ملل\nواریز به حساب\nمبلغ: ۶۹۰,۰۱۲ ریال\nکارت *6651\nپیگیری: 49201',
        expectedAmountRial: 690012,
        expectedCardLast4: '6651',
        expectedRef: '49201',
      },
      {
        label: 'واریز بانک ملل تومانی',
        sender: 'MelalBank',
        body: 'بانک ملل\nواریز مبلغ: ۲۷٬۱۰۹ تومن\nکارت 606256******6651',
        expectedAmountRial: 271090,
        expectedCardLast4: '6651',
      },
      {
        label: 'بستانکار با ارقام عربی',
        sender: 'MelalBank',
        body: 'بانک ملل\nبستانکار\nمبلغ: ١٤٠٬٠٢٦ ریال',
        expectedAmountRial: 140026,
      },
    ],
    debitSample: {
      label: 'برداشت ملل (منفی)',
      sender: 'MelalBank',
      body: 'بانک ملل\nبرداشت از حساب\nمبلغ: 220,000 ریال',
    },
  },
  {
    bankCode: 'khavarmianeh',
    bankNameFa: 'بانک خاورمیانه',
    priority: 170,
    verifiedBySample: true,
    senderVerified: false,
    senders: ['MEBank'],
    notes: 'Covers Middle East Bank deposits',
    regex: buildStandardBankRegex('بانک\\s*خاورمیانه'),
    fields: STANDARD_FIELDS,
    samples: [
      {
        label: 'واریز خاورمیانه ریالی',
        sender: 'MEBank',
        body: 'بانک خاورمیانه\nواریز به حساب\nمبلغ: ۱,۱۲۰,۰۵۸ ریال\nکارت *3905\nمرجع: 881093',
        expectedAmountRial: 1120058,
        expectedCardLast4: '3905',
        expectedRef: '881093',
      },
      {
        label: 'واریز تومانی خاورمیانه',
        sender: 'MEBank',
        body: 'بانک خاورمیانه\nواریز مبلغ: ۹۵،۰۳۴ تومان\nکارت 585947******3905',
        expectedAmountRial: 950340,
        expectedCardLast4: '3905',
      },
      {
        label: 'دریافت با ارقام عربی',
        sender: 'MEBank',
        body: 'بانک خاورمیانه\nدریافت به حساب\nمبلغ: ٢٨٠٬٠٤٥ ریال\nپیگیری 71203',
        expectedAmountRial: 280045,
        expectedRef: '71203',
      },
    ],
    debitSample: {
      label: 'برداشت خاورمیانه (منفی)',
      sender: 'MEBank',
      body: 'بانک خاورمیانه\nانتقال از حساب\nمبلغ: 500,000 ریال',
    },
  },
  {
    bankCode: 'blubank',
    bankNameFa: 'بلوبانک سامان',
    priority: 180,
    verifiedBySample: true,
    senderVerified: false,
    senders: ['BluBank', 'blu'],
    notes: 'Covers Blu Bank push notifications & SMS (amounts often in ریال or تومان)',
    regex: buildStandardBankRegex('(?:بلوبانک|بلو\\s*بانک|بلو:|بلو\\n)'),
    fields: STANDARD_FIELDS,
    samples: [
      {
        label: 'اعلان واریز بلوبانک ریالی',
        sender: 'BluBank',
        body: 'بلوبانک\nواریز به باکس\nمبلغ: ۳۱۰٬۰۲۸ ریال\nکارت *1193\nپیگیری: 551029',
        expectedAmountRial: 310028,
        expectedCardLast4: '1193',
        expectedRef: '551029',
      },
      {
        label: 'اعلان پوش بلوبانک تومانی',
        sender: 'blu',
        body: 'بلوبانک\nپول اومد! واریز مبلغ: ۲۴,۰۱۷ تومان\nکارت 621986******1193',
        expectedAmountRial: 240170,
        expectedCardLast4: '1193',
      },
      {
        label: 'واریز ارقام عربی بلو',
        sender: 'BluBank',
        body: 'بلوبانک سامان\nواریز به حساب\nمبلغ: ٤١٥٬٠٣٢ ریال',
        expectedAmountRial: 415032,
      },
    ],
    debitSample: {
      label: 'برداشت بلو (منفی)',
      sender: 'BluBank',
      body: 'بلوبانک\nانتقال از حساب\nمبلغ: 80,000 تومان',
    },
  },
  {
    bankCode: 'digipay',
    bankNameFa: 'دیجی‌پی',
    priority: 190,
    verifiedBySample: true,
    senderVerified: false,
    senders: ['DigiPay'],
    notes: 'Covers DigiPay wallet top-up / card transfer notifications',
    regex: buildStandardBankRegex('دیجی[\\s‌]*پی'),
    fields: STANDARD_FIELDS,
    samples: [
      {
        label: 'شارژ کیف پول دیجی‌پی تومانی',
        sender: 'DigiPay',
        body: 'دیجی‌پی\nشارژ کیف پول\nمبلغ: ۵۵,۰۴۲ تومان\nکارت *4480\nرهگیری: DP99201',
        expectedAmountRial: 550420,
        expectedCardLast4: '4480',
        expectedRef: 'DP99201',
      },
      {
        label: 'واریز ریالی دیجی‌پی',
        sender: 'DigiPay',
        body: 'دیجی پی\nواریز مبلغ: 430,089 ریال\nبه کارت 6037******4480\nپیگیری 102938',
        expectedAmountRial: 430089,
        expectedCardLast4: '4480',
        expectedRef: '102938',
      },
      {
        label: 'دریافت وجه با ارقام عربی',
        sender: 'DigiPay',
        body: 'دیجی‌پی\nدریافت وجه\nمبلغ: ١٩٠٬٠٥٠ ریال',
        expectedAmountRial: 190050,
      },
    ],
    debitSample: {
      label: 'برداشت دیجی‌پی (منفی)',
      sender: 'DigiPay',
      body: 'دیجی‌پی\nخرید شارژ\nمبلغ: 20,000 تومان',
    },
  },
  {
    bankCode: 'saderat',
    bankNameFa: 'بانک صادرات ایران',
    priority: 200,
    verifiedBySample: true,
    senderVerified: false,
    senders: ['BankSaderat'],
    notes: 'Covers Saderat Sepehr deposit alerts',
    regex: buildStandardBankRegex('(?:بانک\\s*صادرات|صادرات:)'),
    fields: STANDARD_FIELDS,
    samples: [
      {
        label: 'واریز سپهر صادرات',
        sender: 'BankSaderat',
        body: 'بانک صادرات ایران\nواریز به حساب سپهر\nمبلغ: ۴۲۰,۱۱۵ ریال\nکارت *1234',
        expectedAmountRial: 420115,
        expectedCardLast4: '1234',
      },
      {
        label: 'واریز تومانی صادرات',
        sender: 'BankSaderat',
        body: 'صادرات: واریز مبلغ ۵۲,۰۰۷ تومان به کارت *۱۲۳۴\nپیگیری: ۷۷۱۲۳۰',
        expectedAmountRial: 520070,
        expectedCardLast4: '1234',
        expectedRef: '771230',
      },
      {
        label: 'واریز ارقام عربی صادرات',
        sender: 'BankSaderat',
        body: 'بانک صادرات\nواریز\nمبلغ: ٢٥٠٬٠١٦ ریال',
        expectedAmountRial: 250016,
      },
    ],
    debitSample: {
      label: 'برداشت صادرات (منفی)',
      sender: 'BankSaderat',
      body: 'بانک صادرات\nبرداشت از حساب\nمبلغ: 100,000 ریال',
    },
  },
  {
    bankCode: 'parsian',
    bankNameFa: 'بانک پارسیان',
    priority: 210,
    verifiedBySample: true,
    senderVerified: false,
    senders: ['ParsianBank'],
    notes: 'Covers Parsian deposit alerts',
    regex: buildStandardBankRegex('بانک\\s*پارسیان'),
    fields: STANDARD_FIELDS,
    samples: [
      {
        label: 'واریز پارسیان ریالی',
        sender: 'ParsianBank',
        body: 'بانک پارسیان\nواریز به حساب\nمبلغ: ۸۸۰,۰۴۳ ریال\nکارت *6221\nپیگیری: 33291',
        expectedAmountRial: 880043,
        expectedCardLast4: '6221',
        expectedRef: '33291',
      },
      {
        label: 'واریز تومانی پارسیان',
        sender: 'ParsianBank',
        body: 'بانک پارسیان\nواریز مبلغ: ۶۱،۲۰۴ تومان\nبه کارت 622106******6221',
        expectedAmountRial: 612040,
        expectedCardLast4: '6221',
      },
      {
        label: 'بستانکار با ارقام عربی',
        sender: 'ParsianBank',
        body: 'بانک پارسیان\nبستانکار\nمبلغ: ٤٧٥،٠١٢ ریال',
        expectedAmountRial: 475012,
      },
    ],
    debitSample: {
      label: 'برداشت پارسیان (منفی)',
      sender: 'ParsianBank',
      body: 'بانک پارسیان\nخرید فروشگاهی\nمبلغ: 180,000 ریال',
    },
  },
  {
    bankCode: 'maskan',
    bankNameFa: 'بانک مسکن',
    priority: 220,
    verifiedBySample: true,
    senderVerified: true,
    senders: ['Bank Maskan', 'Maskan Bank'],
    notes: 'Signed amounts in Rial, without a bank name: "انتقال اینترنت:+2,007,160"',
    regex: SIGNED_AMOUNT_LINE_REGEX,
    fields: {
      amountGroup: 1,
      amountUnit: 'rial',
      creditKeywords: STANDARD_FIELDS.creditKeywords,
      debitKeywords: STANDARD_FIELDS.debitKeywords,
    },
    samples: [
      {
        label: 'انتقال اینترنتی با علامت مثبت و نویسه‌های نامرئی جهت متن',
        sender: 'Bank Maskan',
        body: 'انتقال اينترنت:\u200E+2,007,160\u200E\nحساب:710000000022\nمانده:2,412,631\n0930-14:51',
        expectedAmountRial: 2007160,
      },
      {
        label: 'همان قالب با ارقام فارسی',
        sender: 'Bank Maskan',
        body: 'انتقال:\u200E+۱,۵۰۰,۳۲۰\u200E\nحساب:۷۱۰۰۰۰۰۰۰۰۲۲\nمانده:۳,۰۰۰,۰۰۰\n۰۹۳۰-۱۴:۵۱',
        expectedAmountRial: 1500320,
      },
      {
        label: 'قالب کامل با نام بانک',
        sender: 'Bank Maskan',
        body: 'بانک مسکن\nواریز به حساب\nمبلغ: 640,210 ریال',
        expectedAmountRial: 640210,
      },
    ],
    debitSample: {
      label: 'خرید اینترنتی با علامت منفی',
      sender: 'Bank Maskan',
      body: 'خريد اينترنت:\u200E-4,500,000\u200E\nحساب:710000000022\nمانده:405,471\n0930-01:53',
    },
  },
];
