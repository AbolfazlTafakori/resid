export interface AmountBreakdown {
  unit: 'toman' | 'rial';
  order: number;
  code: number;
  total: number;
}

/** Null when the Rial amount cannot be typed exactly into a Toman field. */
export function toWholeToman(rial: number): number | null {
  return rial % 10 === 0 ? rial / 10 : null;
}

/** All three parts share one unit; Toman only when none of them loses a Rial. */
export function buildAmountBreakdown(
  orderRial: number,
  codeRial: number,
  totalRial: number,
): AmountBreakdown {
  const order = toWholeToman(orderRial);
  const code = toWholeToman(codeRial);
  const total = toWholeToman(totalRial);
  if (order === null || code === null || total === null) {
    return { unit: 'rial', order: orderRial, code: codeRial, total: totalRial };
  }
  return { unit: 'toman', order, code, total };
}
