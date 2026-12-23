/**
 * Pure integer Rial helpers. Never stores or computes Toman in float inside DB/API.
 * Toman conversion is strictly a UI presentation concern.
 */

/**
 * Branded Rial integer type preventing accidental mixing with unscaled numbers or Toman floats.
 */
export type Rial = bigint & { readonly __brand: 'Rial' };

export function toRial(value: bigint | number | string): Rial {
  const big = typeof value === 'bigint' ? value : BigInt(value);
  if (big < 0n) {
    throw new RangeError(`Rial amount must be non-negative: ${big.toString()}`);
  }
  return big as Rial;
}

export function addRial(a: Rial, b: Rial): Rial {
  return (a + b) as Rial;
}

/** One card-to-card transfer cannot be larger than this at Iranian banks. */
export const CARD_TO_CARD_MAX_RIAL = 150_000_000n;
/** Orders from 1,000,000 Toman up get the wide code range. */
export const LARGE_ORDER_MIN_RIAL = 10_000_000n;
/** Up to 999 Toman for small orders and 9,999 Toman for large ones. */
export const SMALL_ORDER_MAX_CODE = 9_990;
export const LARGE_ORDER_MAX_CODE = 99_990;

/**
 * Largest unique code (in Rial) that may be added to an order. It is only ever added, never
 * subtracted. A wider range means more orders of one price can be open on a card at the same time.
 * Near the card-to-card cap the range shrinks, so the total still fits in one transfer.
 */
export function computeCodeMax(baseAmountRial: bigint): number {
  if (baseAmountRial <= 0n) {
    throw new RangeError('baseAmountRial must be positive');
  }
  const range = baseAmountRial >= LARGE_ORDER_MIN_RIAL ? LARGE_ORDER_MAX_CODE : SMALL_ORDER_MAX_CODE;
  const roomToCap = Number(CARD_TO_CARD_MAX_RIAL - baseAmountRial);
  return roomToCap >= SMALL_ORDER_MAX_CODE ? Math.min(range, roomToCap) : range;
}

/** Picks a unique positive Rial suffix that makes the total a whole number of Tomans. */
export function pickUniqueAmountCodeRial(
  baseAmountRial: bigint,
  randomIntFn: (min: number, maxExclusive: number) => number,
): number {
  const codeMax = computeCodeMax(baseAmountRial);
  const alignOffset = Number((10n - (baseAmountRial % 10n)) % 10n);
  const maxTomanSteps = Math.floor((codeMax - alignOffset) / 10);
  return alignOffset + randomIntFn(1, maxTomanSteps + 1) * 10;
}

export function bigIntRialToSafeNumber(value: bigint): number {
  if (value > BigInt(Number.MAX_SAFE_INTEGER) || value < BigInt(Number.MIN_SAFE_INTEGER)) {
    throw new RangeError(`Rial value exceeds safe integer range: ${value.toString()}`);
  }
  return Number(value);
}

/**
 * Converts Rial integer to Toman string for UI display only (integer division by 10).
 */
export function rialToTomanDisplay(rial: bigint | number | string): {
  tomanWhole: string;
  remainderRial: number;
} {
  const rialBig = typeof rial === 'bigint' ? rial : BigInt(rial);
  const toman = rialBig / 10n;
  const remainder = Number(rialBig % 10n);
  return {
    tomanWhole: toman.toString(),
    remainderRial: remainder,
  };
}

const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';

export function normalizeDigits(input: string): string {
  let out = '';
  for (const ch of input) {
    const faIdx = PERSIAN_DIGITS.indexOf(ch);
    if (faIdx !== -1) {
      out += String(faIdx);
      continue;
    }
    const arIdx = ARABIC_DIGITS.indexOf(ch);
    if (arIdx !== -1) {
      out += String(arIdx);
      continue;
    }
    out += ch;
  }
  return out;
}

/**
 * Normalizes Persian/Arabic-Indic numerals and common Arabic codepage letters (ي -> ی, ك -> ک)
 * commonly emitted by Iranian banking SMS gateways before regex matching.
 */
export function normalizeBankText(input: string): string {
  return normalizeDigits(input)
    .replace(/[\u064A\u0649]/g, 'ی')
    .replace(/\u0643/g, 'ک')
    .replace(/\u0629/g, 'ه');
}

export function maskCardNumber(cardNumber: string): string {
  const digits = normalizeDigits(cardNumber).replace(/\D/g, '');
  if (digits.length === 16) {
    return `${digits.slice(0, 4)}-${digits.slice(4, 6)}**-****-${digits.slice(12, 16)}`;
  }
  return cardNumber;
}

/**
 * Parses a percentage string/number (e.g. "2.00" or "1.5") into basis points [0..10000]
 * using integer-only parsing so fee math never uses IEEE-754 floats.
 */
export function parseFeePercentToBps(feePercent: string | number): bigint {
  const raw = typeof feePercent === 'number' ? feePercent.toFixed(2) : feePercent.trim();
  const match = /^(\d{1,3})(?:\.(\d{1,2}))?$/.exec(raw);
  if (!match) {
    throw new RangeError(`Invalid fee percent value: ${raw}`);
  }
  const whole = BigInt(match[1] ?? '0');
  const fracRaw = (match[2] ?? '').padEnd(2, '0');
  const frac = BigInt(fracRaw || '0');
  const bps = whole * 100n + frac;
  if (bps < 0n || bps > 10_000n) {
    throw new RangeError(`Fee percent out of [0, 100] range: ${raw}`);
  }
  return bps;
}

/**
 * Computes gateway fee and merchant net amount in Rial with integer half-up rounding.
 */
export function computeOrderFeeRial(
  totalAmountRial: bigint,
  feePercent: string | number,
): { feeRial: bigint; netRial: bigint } {
  if (totalAmountRial < 0n) {
    throw new RangeError(`Total Rial must be non-negative: ${totalAmountRial.toString()}`);
  }
  const bps = parseFeePercentToBps(feePercent);
  const rawFee = (totalAmountRial * bps + 5_000n) / 10_000n;
  const feeRial = rawFee > totalAmountRial ? totalAmountRial : rawFee;
  return {
    feeRial,
    netRial: totalAmountRial - feeRial,
  };
}
