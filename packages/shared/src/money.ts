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

export function computeCodeMax(baseAmountRial: bigint): number {
  if (baseAmountRial <= 0n) {
    throw new RangeError('baseAmountRial must be positive');
  }
  if (baseAmountRial >= 100_000n) {
    return 1999;
  }
  const scaled = Math.round(Number(baseAmountRial) * 0.02);
  return Math.min(1999, Math.max(49, scaled));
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
