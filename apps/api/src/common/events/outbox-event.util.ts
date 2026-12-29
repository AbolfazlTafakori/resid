import crypto from 'node:crypto';
import {
  events,
  merchants,
  type ResidDatabase,
  webhookDeliveries,
  webhookEndpoints,
} from '@resid/db';
import type { PaymentLinkEventType } from '@resid/shared';
import { eq } from 'drizzle-orm';

export type OutboxTx = Parameters<Parameters<ResidDatabase['transaction']>[0]>[0];

export interface OutboxEventData {
  payment_link_id: string | null;
  order_ref: string | null;
  total_rial: number;
  status: string;
  paid_at?: string | null;
  inbound_source?: string | null;
  inbound_id?: string;
  order_id?: string;
  payment_page_id?: string;
  crypto?: { asset: string; network: string; amount: string; txid: string };
  cancelled_by?: 'merchant' | 'customer';
}

/**
 * Builds the canonical signed webhook envelope emitted by transactional outbox events.
 */
export function buildOutboxEventEnvelope(params: {
  id: string;
  event: PaymentLinkEventType;
  createdAt: Date;
  data: OutboxEventData;
}): Record<string, unknown> {
  return {
    id: params.id,
    event: params.event,
    created_at: params.createdAt.toISOString(),
    data: {
      ...(params.data.crypto
        ? {
            crypto: params.data.crypto,
            order_id: params.data.order_id,
            payment_page_id: params.data.payment_page_id,
          }
        : {}),
      payment_link_id: params.data.payment_link_id,
      order_ref: params.data.order_ref,
      total_rial: params.data.total_rial,
      status: params.data.status,
      ...(params.data.paid_at !== undefined ? { paid_at: params.data.paid_at } : {}),
      ...(params.data.inbound_source !== undefined
        ? { inbound_source: params.data.inbound_source }
        : {}),
      ...(params.data.inbound_id !== undefined ? { inbound_id: params.data.inbound_id } : {}),
      ...(params.data.cancelled_by !== undefined ? { cancelled_by: params.data.cancelled_by } : {}),
    },
  };
}

function endpointAcceptsEvent(epEvents: string[], eventName: PaymentLinkEventType): boolean {
  if (epEvents.length === 0) return true;
  return epEvents.includes(eventName);
}

async function resolveDeliveryTargetsInTx(
  tx: OutboxTx,
  merchantId: string,
  eventName: PaymentLinkEventType,
  options: { forceEndpointId?: string; allowLegacyFallback: boolean },
): Promise<Array<{ endpointId: string | null; targetUrl: string }>> {
  const allEndpoints = await tx
    .select()
    .from(webhookEndpoints)
    .where(eq(webhookEndpoints.merchantId, merchantId));

  if (options.forceEndpointId) {
    const matched = allEndpoints.find((ep) => ep.id === options.forceEndpointId);
    return matched ? [{ endpointId: matched.id, targetUrl: matched.url }] : [];
  }

  if (allEndpoints.length > 0) {
    return allEndpoints
      .filter((ep) => ep.active && endpointAcceptsEvent(ep.events, eventName))
      .map((ep) => ({ endpointId: ep.id, targetUrl: ep.url }));
  }

  if (!options.allowLegacyFallback) {
    return [];
  }

  const merchantRows = await tx
    .select({ webhookUrl: merchants.webhookUrl })
    .from(merchants)
    .where(eq(merchants.id, merchantId))
    .limit(1);
  const fallbackUrl = merchantRows[0]?.webhookUrl;
  return fallbackUrl ? [{ endpointId: null, targetUrl: fallbackUrl }] : [];
}

async function insertOutboxDeliveriesInTx(
  tx: OutboxTx,
  params: {
    merchantId: string;
    orderId: string | null;
    eventId: string;
    event: PaymentLinkEventType;
    payload: Record<string, unknown>;
    createdAt: Date;
    targets: Array<{ endpointId: string | null; targetUrl: string }>;
  },
): Promise<string[]> {
  if (params.targets.length === 0) return [];
  const inserted = await tx
    .insert(webhookDeliveries)
    .values(
      params.targets.map((target) => ({
        merchantId: params.merchantId,
        orderId: params.orderId,
        eventId: params.eventId,
        endpointId: target.endpointId,
        targetUrl: target.targetUrl,
        event: params.event,
        status: 'pending' as const,
        payload: params.payload,
        createdAt: params.createdAt,
        updatedAt: params.createdAt,
      })),
    )
    .onConflictDoNothing()
    .returning({ id: webhookDeliveries.id });
  return inserted.map((r) => r.id);
}

/**
 * Inserts an immutable event row and one delivery row per matching active webhook
 * endpoint in the caller's transaction (transactional outbox).
 */
export async function recordOutboxEventInTx(
  tx: OutboxTx,
  params: {
    merchantId: string;
    paymentLinkId: string | null;
    orderId: string | null;
    event: PaymentLinkEventType;
    data: OutboxEventData;
    createdAt?: Date;
    forceEndpointId?: string;
    allowLegacyFallback?: boolean;
  },
): Promise<{ eventId: string; deliveryIds: string[]; envelope: Record<string, unknown> }> {
  const eventId = crypto.randomUUID();
  const createdAt = params.createdAt ?? new Date();
  const envelope = buildOutboxEventEnvelope({
    id: eventId,
    event: params.event,
    createdAt,
    data: params.data,
  });

  await tx.insert(events).values({
    id: eventId,
    merchantId: params.merchantId,
    paymentLinkId: params.paymentLinkId,
    orderId: params.orderId,
    event: params.event,
    payload: envelope,
    createdAt,
  });

  const targets = await resolveDeliveryTargetsInTx(tx, params.merchantId, params.event, {
    ...(params.forceEndpointId ? { forceEndpointId: params.forceEndpointId } : {}),
    allowLegacyFallback: params.allowLegacyFallback ?? params.event !== 'payment_link.unmatched',
  });
  const deliveryIds = await insertOutboxDeliveriesInTx(tx, {
    merchantId: params.merchantId,
    orderId: params.orderId,
    eventId,
    event: params.event,
    payload: envelope,
    createdAt,
    targets,
  });

  return { eventId, deliveryIds, envelope };
}
