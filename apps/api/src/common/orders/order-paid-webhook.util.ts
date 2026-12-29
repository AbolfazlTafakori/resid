import { bigIntRialToSafeNumber } from '@resid/shared';

export interface OrderPaidWebhookOrderSnapshot {
  id: string;
  merchantOrderRef: string;
  baseAmountRial: bigint;
  code: number;
  totalAmountRial: bigint;
  cardId: string | null;
}

/**
 * Builds the canonical `order.paid` webhook payload shared across automatic
 * inbound matching, Fix-It replay, and manual unmatched reconciliation.
 */
export function buildOrderPaidWebhookPayload(params: {
  order: OrderPaidWebhookOrderSnapshot;
  inboundId: string;
  paidAt: Date;
  manualConfirmation?: boolean;
}): Record<string, unknown> {
  return {
    event: 'order.paid',
    order_id: params.order.id,
    merchant_order_ref: params.order.merchantOrderRef,
    base_amount_rial: bigIntRialToSafeNumber(params.order.baseAmountRial),
    code: params.order.code,
    total_amount_rial: bigIntRialToSafeNumber(params.order.totalAmountRial),
    paid_at: params.paidAt.toISOString(),
    card_id: params.order.cardId,
    matched_inbound_id: params.inboundId,
    ...(params.manualConfirmation ? { manual_confirmation: true } : {}),
  };
}
