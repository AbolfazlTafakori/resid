import { DUPLICATE_DEPOSIT_WINDOW_MINUTES, type FailureReason } from '@resid/shared';

/** How far back a closed order still explains an incoming amount. */
export const EXPLAIN_LOOKBACK_MS = 24 * 60 * 60_000;

export interface ExplainableOrder {
  status: string;
  baseAmountRial: bigint;
  totalAmountRial: bigint;
  reservedAt: Date;
  expiresAt: Date;
  paidAt: Date | null;
  updatedAt: Date;
}

export interface UnmatchedPayment {
  amountRial: bigint;
  paymentTime: Date;
  graceMinutes: number;
}

type ExplainedReason = Extract<
  FailureReason,
  'LATE_PAYMENT' | 'POSSIBLE_DOUBLE_PAYMENT' | 'ORDER_CANCELLED' | 'ROUNDED_AMOUNT'
>;

const REASON_PRIORITY: ExplainedReason[] = [
  'LATE_PAYMENT',
  'POSSIBLE_DOUBLE_PAYMENT',
  'ORDER_CANCELLED',
  'ROUNDED_AMOUNT',
];

/** Why this order could be what an unmatched payment was meant for, or null if it cannot be. */
export function explainOrder(
  order: ExplainableOrder,
  payment: UnmatchedPayment,
): ExplainedReason | null {
  const paidAtMs = payment.paymentTime.getTime();
  if (order.totalAmountRial !== payment.amountRial) {
    const paidBaseOnly = order.status === 'pending' && order.baseAmountRial === payment.amountRial;
    return paidBaseOnly ? 'ROUNDED_AMOUNT' : null;
  }
  if (paidAtMs < order.reservedAt.getTime() - payment.graceMinutes * 60_000) return null;

  return explainSameTotal(order, paidAtMs);
}

function explainSameTotal(order: ExplainableOrder, paidAtMs: number): ExplainedReason | null {
  const oldest = paidAtMs - EXPLAIN_LOOKBACK_MS;
  if (order.status === 'cooling' || order.status === 'expired') {
    return order.expiresAt.getTime() >= oldest ? 'LATE_PAYMENT' : null;
  }
  if (order.status === 'cancelled') {
    return order.updatedAt.getTime() >= oldest ? 'ORDER_CANCELLED' : null;
  }
  if (order.status === 'paid' || order.status === 'paid_review') {
    const sincePaid = order.paidAt ? Math.abs(paidAtMs - order.paidAt.getTime()) : Infinity;
    return sincePaid <= DUPLICATE_DEPOSIT_WINDOW_MINUTES * 60_000
      ? 'POSSIBLE_DOUBLE_PAYMENT'
      : null;
  }
  return null;
}

export function explainUnmatched(
  orders: ExplainableOrder[],
  payment: UnmatchedPayment,
): FailureReason {
  const found = new Set(orders.map((order) => explainOrder(order, payment)));
  return REASON_PRIORITY.find((reason) => found.has(reason)) ?? 'NO_MATCHING_PENDING_ORDER';
}
