import { Injectable, Optional } from '@nestjs/common';
import { MetricsService } from '../common/metrics/metrics.service';
import { RedisService } from '../common/redis/redis.service';
import { QueueService } from './queue.service';

@Injectable()
export class OrderEffectsService {
  constructor(
    readonly queue: QueueService,
    readonly metrics: MetricsService,
    @Optional() readonly redis?: RedisService,
  ) {}

  async enqueueOrderExpiry(orderId: string, delayMs: number): Promise<void> {
    await this.queue.enqueueOrderExpiry(orderId, delayMs).catch(() => undefined);
  }

  async enqueueCryptoWebhooks(ids:readonly string[],legacyId?:string) {
    for(const id of ids) await this.queue.enqueueWebhookDelivery(id,0,true,true).catch(()=>undefined);
    if(legacyId) await this.queue.enqueueWebhookDelivery(legacyId,0,false,true).catch(()=>undefined);
  }

  async enqueueWebhookDelivery(
    deliveryId: string | null | undefined,
    outbox = false,
  ): Promise<void> {
    if (!deliveryId) return;
    if (outbox) {
      await this.queue.enqueueWebhookDelivery(deliveryId, 0, true).catch(() => undefined);
      return;
    }
    await this.queue.enqueueWebhookDelivery(deliveryId).catch(() => undefined);
  }

  async enqueueWebhookDeliveries(deliveryIds: readonly string[], outbox = true): Promise<void> {
    for (const id of deliveryIds) {
      await this.enqueueWebhookDelivery(id, outbox);
    }
  }

  async publishPaymentLinkStatus(
    publicId: string | null | undefined,
    status: string,
  ): Promise<void> {
    if (!publicId || !this.redis) return;
    await this.redis.publishPaymentLinkStatus(publicId, status).catch(() => undefined);
  }

  /** Broadcast to anything that watches every payment rather than one. Never fatal. */
  async announcePaidPaymentLink(publicId: string | null | undefined): Promise<void> {
    if (!publicId || !this.redis) return;
    await this.redis.publishPaidPaymentLink(publicId).catch(() => undefined);
  }

  async notifyUnmatchedInbound(params: {
    merchantId: string;
    entityId: string;
    summary: string;
  }): Promise<void> {
    await this.queue
      .enqueueAdminNotification({
        type: 'unmatched_inbound',
        merchantId: params.merchantId,
        entityId: params.entityId,
        summary: params.summary,
      })
      .catch(() => undefined);
  }

  recordOrderReserved(merchantId: string): void {
    this.metrics.incCounter('orders_reserved_total', { merchantId });
    this.metrics.incCounter('resid_orders_reserved_total', { merchantId });
  }

  recordOrderPaid(merchantId: string): void {
    this.metrics.incCounter('orders_paid_total', { merchantId });
    this.metrics.incCounter('resid_orders_paid_total', { merchantId });
  }

  recordIngestOutcome(params: {
    source: string;
    elapsedSec: number;
    matchStatus: string;
    dedupe: boolean;
    merchantId: string;
  }): void {
    this.metrics.observeHistogram('ingest_latency_seconds', params.elapsedSec, {
      source: params.source,
    });
    this.metrics.incCounter('resid_ingest_messages_total', {
      status: params.matchStatus,
      dedupe: String(params.dedupe),
    });
    if (params.dedupe) return;
    if (params.matchStatus === 'matched') {
      this.recordOrderPaid(params.merchantId);
    } else if (params.matchStatus === 'unmatched') {
      this.metrics.incCounter('unmatched_total', { merchantId: params.merchantId });
    }
  }
}
