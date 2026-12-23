import { normalizeBankText } from '@resid/shared';

export interface DepositReport {
  source: 'sms' | 'notification';
  body: string;
  reference?: string | null;
}

/** A deposit already matched to an order, as a candidate for "the same money reported again". */
export interface MatchedDeposit extends DepositReport {
  orderId: string;
  /** The shop the order belongs to; it can differ from the phone's shop on a shared card. */
  merchantId: string;
  cardId: string | null;
  deviceId: string;
}

const BALANCE_KEYWORD = /مانده|موجودی/;

function comparableBody(body: string): string {
  return normalizeBankText(body)
    .replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isSameDeposit(incoming: DepositReport, prior: DepositReport): boolean {
  if (incoming.reference && prior.reference) return incoming.reference === prior.reference;
  if (incoming.source !== prior.source) return true;
  const body = comparableBody(incoming.body);
  if (body !== comparableBody(prior.body)) return false;
  // Two equal transfers can produce word-for-word equal SMS; only a balance or reference tells them apart.
  return incoming.source === 'notification' || Boolean(incoming.reference) || BALANCE_KEYWORD.test(body);
}

/**
 * A report that names no card is also compared with deposits relayed by the same phone, because
 * its twin may have named a second card of the merchant.
 */
export function isOnSameCard(
  prior: MatchedDeposit,
  incoming: { cardId: string | null; deviceId: string; namesCard: boolean },
): boolean {
  if (prior.cardId === incoming.cardId) return true;
  return !incoming.namesCard && prior.deviceId === incoming.deviceId;
}
