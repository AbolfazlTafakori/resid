import {
  isPersonalMobileSender,
  type ParsedInboundData,
  type TransactionKind,
  TRANSACTION_KINDS,
} from '@resid/shared';

/** A bank or SMSC clock running ahead must not hide a payment that has already reached us. */
export function effectiveBankTime(bankTs: Date, receivedAt: Date): Date {
  return bankTs < receivedAt ? bankTs : receivedAt;
}

function transactionKindOf(parsed: ParsedInboundData): TransactionKind {
  return parsed.transactionKind ?? 'deposit';
}

export function requiresManualReview(parsed: ParsedInboundData): boolean {
  return TRANSACTION_KINDS[transactionKindOf(parsed)].policy !== 'auto';
}

/** Anyone can text a fake deposit from a mobile number, so only a registered one is believed. */
export function isUntrustedSender(
  message: { source: 'sms' | 'notification'; sender: string },
  isRegisteredSender: (sender: string) => boolean,
): boolean {
  return (
    message.source === 'sms' &&
    isPersonalMobileSender(message.sender) &&
    !isRegisteredSender(message.sender)
  );
}

/**
 * Pending orders win. A cooling order is eligible only when nothing is pending and the money left
 * before the order expired, i.e. the phone was just slow to relay it.
 */
export function selectCandidates<T extends { status: string; expiresAt: Date }>(
  lockedOrders: T[],
  paymentTime: Date,
  allowCooling: boolean,
): T[] {
  const pending = lockedOrders.filter((order) => order.status !== 'cooling');
  if (pending.length > 0 || !allowCooling) return pending;
  return lockedOrders.filter(
    (order) => order.status === 'cooling' && paymentTime <= order.expiresAt,
  );
}
