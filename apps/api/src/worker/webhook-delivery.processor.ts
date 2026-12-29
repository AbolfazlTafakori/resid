import { Injectable } from '@nestjs/common';
import { merchants, webhookDeliveries, webhookEndpoints } from '@resid/db';
import { hmacSha256Hex, openSecret } from '@resid/shared/server';
import { eq } from 'drizzle-orm';
import { AppConfigService } from '../common/config/app-config.service';
import { DrizzleService } from '../common/db/drizzle.service';
import { PinoLoggerService } from '../common/logger/pino-logger.service';
import { MetricsService } from '../common/metrics/metrics.service';
import { assertPublicHttpUrl } from '../common/utils/ssrf-guard';
import { computeOutboxRetryDelayMs, type QueueService } from './queue.service';

interface DeliveryTarget {
  url: string;
  sealedSecret: string | null;
  isOutbox: boolean;
  disabledReason?: string;
}

@Injectable()
export class WebhookDeliveryProcessor {
  constructor(
    private readonly drizzle: DrizzleService,
    private readonly config: AppConfigService,
    private readonly logger: PinoLoggerService,
    private readonly metrics: MetricsService,
  ) {}

  private decryptSealedSecret(sealed: string | null): string {
    if (!sealed) return '';
    return openSecret(
      sealed,
      this.config.env.APP_ENCRYPTION_KEY,
      this.config.previousEncryptionKeys,
    );
  }

  private async resolveTarget(
    delivery: typeof webhookDeliveries.$inferSelect,
    merchant: typeof merchants.$inferSelect,
  ): Promise<DeliveryTarget> {
    const isOutbox = Boolean(delivery.eventId);
    if (delivery.endpointId) {
      const endpointRows = await this.drizzle.db
        .select()
        .from(webhookEndpoints)
        .where(eq(webhookEndpoints.id, delivery.endpointId))
        .limit(1);
      const endpoint = endpointRows[0];
      if (!endpoint || !endpoint.active) {
        return {
          url: '',
          sealedSecret: null,
          isOutbox,
          disabledReason: 'Webhook endpoint is disabled or removed',
        };
      }
      return {
        url: endpoint.url,
        sealedSecret: endpoint.secretEncrypted,
        isOutbox,
      };
    }

    const url = delivery.targetUrl ?? merchant.webhookUrl ?? '';
    return {
      url,
      sealedSecret: merchant.webhookSecret,
      isOutbox,
      ...(url ? {} : { disabledReason: 'Merchant has no webhook_url configured' }),
    };
  }

  private async dispatchSignedWebhook(
    delivery: typeof webhookDeliveries.$inferSelect,
    target: DeliveryTarget,
  ): Promise<{ ok: boolean; responseCode: number | null; errorMessage: string | null }> {
    const body = JSON.stringify(delivery.payload);
    const timestamp = String(Math.floor(Date.now() / 1000));
    const secret = this.decryptSealedSecret(target.sealedSecret);
    const signingInput = target.isOutbox ? `${timestamp}.${body}` : `${body}${timestamp}`;
    const signature = secret ? hmacSha256Hex(signingInput, secret) : '';

    try {
      const allowPrivate =
        this.config.env.WEBHOOK_ALLOW_PRIVATE_HOSTS || this.config.env.NODE_ENV !== 'production';
      await assertPublicHttpUrl(target.url, allowPrivate);
      const response = await fetch(target.url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Resid-Event': delivery.event,
          'X-Resid-Delivery-Id': delivery.id,
          'X-Resid-Timestamp': timestamp,
          ...(delivery.eventId ? { 'X-Resid-Event-Id': delivery.eventId } : {}),
          ...(signature ? { 'X-Resid-Signature': `sha256=${signature}` } : {}),
        },
        body,
        redirect: 'error',
        signal: AbortSignal.timeout(10_000),
      });
      if (response.ok) {
        return { ok: true, responseCode: response.status, errorMessage: null };
      }
      return {
        ok: false,
        responseCode: response.status,
        errorMessage: `HTTP ${response.status} ${response.statusText}`,
      };
    } catch (err: unknown) {
      return {
        ok: false,
        responseCode: null,
        errorMessage: err instanceof Error ? err.message : 'Webhook request failed',
      };
    }
  }

  private async markSent(
    delivery: typeof webhookDeliveries.$inferSelect,
    merchantId: string,
    responseCode: number,
  ): Promise<void> {
    const now = new Date();
    await this.drizzle.db
      .update(webhookDeliveries)
      .set({
        status: 'sent',
        attempts: delivery.attempts + 1,
        responseCode,
        lastError: null,
        nextRetryAt: null,
        sentAt: now,
        updatedAt: now,
      })
      .where(eq(webhookDeliveries.id, delivery.id));

    this.metrics.incCounter('webhook_delivered_total', { event: delivery.event });
    this.metrics.incCounter('resid_webhooks_delivered_total', {
      status: 'sent',
      event: delivery.event,
    });
    this.logger.info(
      { merchantId, orderId: delivery.orderId, deliveryId: delivery.id, responseCode },
      'webhook_delivered',
    );
  }

  private async markAttemptFailed(params: {
    delivery: typeof webhookDeliveries.$inferSelect;
    attemptNumber: number;
    maxAttempts: number;
    isOutbox: boolean;
    responseCode: number | null;
    errorMessage: string;
  }): Promise<void> {
    const isFinalAttempt = params.attemptNumber >= params.maxAttempts;
    const backoffMs = params.isOutbox
      ? computeOutboxRetryDelayMs(params.attemptNumber, this.config.env.WEBHOOK_BACKOFF_MS)
      : this.config.env.WEBHOOK_BACKOFF_MS * 2 ** Math.max(0, params.attemptNumber - 1);
    const nextRetryAt = isFinalAttempt ? null : new Date(Date.now() + backoffMs);

    await this.drizzle.db
      .update(webhookDeliveries)
      .set({
        status: isFinalAttempt ? 'failed' : 'pending',
        attempts: params.delivery.attempts + 1,
        responseCode: params.responseCode,
        lastError: params.errorMessage,
        nextRetryAt,
        updatedAt: new Date(),
      })
      .where(eq(webhookDeliveries.id, params.delivery.id));

    if (isFinalAttempt) {
      this.metrics.incCounter('webhook_failed_total', { event: params.delivery.event });
    }
    this.metrics.incCounter('resid_webhooks_delivered_total', {
      status: isFinalAttempt ? 'failed' : 'retrying',
      event: params.delivery.event,
    });
    if (!isFinalAttempt) {
      throw new Error(params.errorMessage);
    }
  }

  // If the process stopped between commit and enqueue, recover the original job, not a new event.
  async requeueMissingCryptoDeliveries(queue:QueueService) {
    const {rows}=await this.drizzle.pool.query<{id:string; outbox:boolean}>(`
      SELECT w.id, w.event_id IS NOT NULL AS outbox
      FROM webhook_deliveries w JOIN orders o ON o.id=w.order_id
      WHERE o.crypto_deposit_id IS NOT NULL AND w.status='pending' AND w.attempts=0
        AND w.created_at<now()-interval '2 minutes'
      ORDER BY w.created_at LIMIT 100`);
    for(const row of rows) await queue.enqueueWebhookDelivery(row.id,0,row.outbox,true);
  }

  async processDelivery(deliveryId: string, attemptNumber = 1, maxAttempts = 5): Promise<void> {
    const rows = await this.drizzle.db
      .select({ delivery: webhookDeliveries, merchant: merchants })
      .from(webhookDeliveries)
      .innerJoin(merchants, eq(webhookDeliveries.merchantId, merchants.id))
      .where(eq(webhookDeliveries.id, deliveryId))
      .limit(1);

    const record = rows[0];
    if (!record || record.delivery.status === 'sent') return;

    const { delivery, merchant } = record;
    const target = await this.resolveTarget(delivery, merchant);
    if (target.disabledReason || !target.url) {
      await this.markAttemptFailed({
        delivery,
        attemptNumber: maxAttempts,
        maxAttempts,
        isOutbox: target.isOutbox,
        responseCode: null,
        errorMessage: target.disabledReason ?? 'Merchant has no webhook_url configured',
      });
      return;
    }

    const result = await this.dispatchSignedWebhook(delivery, target);
    if (result.ok && result.responseCode !== null) {
      await this.markSent(delivery, merchant.id, result.responseCode);
      return;
    }

    await this.markAttemptFailed({
      delivery,
      attemptNumber,
      maxAttempts,
      isOutbox: target.isOutbox,
      responseCode: result.responseCode,
      errorMessage: result.errorMessage ?? 'Webhook request failed',
    });
  }
}
