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

/**
 * Upper bound (inclusive) of the unique per-order suffix. The suffix is only ever ADDED to the
 * base amount — never subtracted — so the customer-facing total is always >= the order amount.
 * It stays within the last 4 digits (max 9999 Rial) and is capped at ~2% of the base, so for a
 * 1,000,000 Rial order the total lands at e.g. 1,000,143. A wider range means more simultaneously
 * reservable unique amounts per card, which matters for high-throughput festival-style traffic.
 */
export const MAX_ORDER_CODE = 9999;

export function computeCodeMax(baseAmountRial: bigint): number {
  if (baseAmountRial <= 0n) {
    throw new RangeError('baseAmountRial must be positive');
  }
  const scaled = Math.round(Number(baseAmountRial) * 0.02);
  return Math.min(MAX_ORDER_CODE, Math.max(49, scaled));
}

/**
 * Picks a unique positive Rial suffix aligned to whole Tomans (multiples of 10 Rials) whenever
 * the code range permits, so `total_amount_rial % 10 === 0` and displayed Toman * 10 === Rial.
 */
export function pickUniqueAmountCodeRial(
  baseAmountRial: bigint,
  randomIntFn: (min: number, maxExclusive: number) => number,
): number {
  const codeMax = computeCodeMax(baseAmountRial);
  const alignOffset = Number((10n - (baseAmountRial % 10n)) % 10n);
  const remaining = codeMax - alignOffset;
  if (remaining >= 10) {
    const maxTomanSteps = Math.floor(remaining / 10);
    const tomanStep = randomIntFn(1, maxTomanSteps + 1);
    return alignOffset + tomanStep * 10;
  }
  return randomIntFn(1, codeMax + 1);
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
