import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import {
  WEBHOOK_OUTBOX_MAX_ATTEMPTS,
  WEBHOOK_OUTBOX_RETRY_DELAYS_MS,
} from '@resid/shared';
import { Queue } from 'bullmq';
import { AppConfigService } from '../common/config/app-config.service';
import { RedisService } from '../common/redis/redis.service';

export function computeOutboxRetryDelayMs(
  attemptNumber: number,
  webhookBackoffMs: number,
): number {
  const idx = Math.max(0, Math.min(WEBHOOK_OUTBOX_RETRY_DELAYS_MS.length - 1, attemptNumber - 1));
  const targetDelay = WEBHOOK_OUTBOX_RETRY_DELAYS_MS[idx] ?? 86_400_000;
  if (webhookBackoffMs < 10_000) {
    return Math.max(10, Math.round((targetDelay * webhookBackoffMs) / 10_000));
  }
  return targetDelay;
}

export const QUEUE_NAMES = {
  WEBHOOK_DELIVERY: 'webhook-delivery',
  ORDER_EXPIRY: 'order-expiry',
  DEVICE_TIMEOUT: 'device-timeout',
} as const;

export interface WebhookDeliveryJobData {
  deliveryId: string;
  outbox?: boolean;
}

export interface OrderExpiryJobData {
  orderId?: string;
}

export type AdminNotificationJobData = {
  type: 'unmatched_inbound' | 'device_timeout';
  merchantId: string;
  entityId: string;
  summary: string;
};

@Injectable()
export class QueueService implements OnModuleDestroy {
  private webhookQueue?: Queue<WebhookDeliveryJobData>;
  private orderExpiryQueue?: Queue<OrderExpiryJobData>;
  private deviceTimeoutQueue?: Queue<Record<string, unknown>>;

  constructor(
    private readonly redis: RedisService,
    private readonly config: AppConfigService,
  ) {}

  private getWebhookQueue(): Queue<WebhookDeliveryJobData> {
    if (!this.webhookQueue) {
      this.webhookQueue = new Queue<WebhookDeliveryJobData>(QUEUE_NAMES.WEBHOOK_DELIVERY, {
        connection: this.redis.createBullMqConnection(),
        defaultJobOptions: {
          attempts: 5,
          backoff: { type: 'exponential', delay: this.config.env.WEBHOOK_BACKOFF_MS },
          removeOnComplete: 500,
          removeOnFail: 1000,
        },
      });
    }
    return this.webhookQueue;
  }

  private getOrderExpiryQueue(): Queue<OrderExpiryJobData> {
    if (!this.orderExpiryQueue) {
      this.orderExpiryQueue = new Queue<OrderExpiryJobData>(QUEUE_NAMES.ORDER_EXPIRY, {
        connection: this.redis.createBullMqConnection(),
        defaultJobOptions: {
          removeOnComplete: 500,
          removeOnFail: 500,
        },
      });
    }
    return this.orderExpiryQueue;
  }

  private getDeviceTimeoutQueue(): Queue<Record<string, unknown>> {
    if (!this.deviceTimeoutQueue) {
      this.deviceTimeoutQueue = new Queue<Record<string, unknown>>(QUEUE_NAMES.DEVICE_TIMEOUT, {
        connection: this.redis.createBullMqConnection(),
        defaultJobOptions: {
          removeOnComplete: 200,
          removeOnFail: 200,
        },
      });
    }
    return this.deviceTimeoutQueue;
  }

  async enqueueWebhookDelivery(deliveryId: string, delayMs = 0, outbox = false, stable = false): Promise<void> {
    await this.getWebhookQueue().add(
      'deliver',
      { deliveryId, outbox },
      {
        jobId: stable ? `crypto-webhook-${deliveryId}` : `webhook-${deliveryId}-${Date.now()}`,
        delay: delayMs,
        ...(outbox
          ? {
              attempts: WEBHOOK_OUTBOX_MAX_ATTEMPTS,
              backoff: { type: 'resid-outbox', delay: 60_000 },
            }
          : {}),
      },
    );
  }

  async enqueueOrderExpiry(orderId: string, delayMs: number): Promise<void> {
    await this.getOrderExpiryQueue().add(
      'expire-order',
      { orderId },
      {
        delay: Math.max(0, delayMs),
        jobId: `expire-${orderId}-${Date.now()}`,
      },
    );
  }

  async enqueueAdminNotification(data: AdminNotificationJobData): Promise<void> {
    await this.getDeviceTimeoutQueue().add('admin-alert', data);
  }

  async registerRepeatableJobs(): Promise<void> {
    await this.getOrderExpiryQueue().add(
      'sweep-expiries',
      {},
      {
        repeat: { every: 30_000 },
        jobId: 'repeat-sweep-expiries',
      },
    );
    await this.getDeviceTimeoutQueue().add(
      'sweep-device-timeouts',
      {},
      {
        repeat: { every: 60_000 },
        jobId: 'repeat-sweep-device-timeouts',
      },
    );
    await this.getDeviceTimeoutQueue().add(
      'evaluate-alerts',
      {},
      {
        repeat: { every: 60_000 },
        jobId: 'repeat-evaluate-alerts',
      },
    );
    await this.getDeviceTimeoutQueue().add(
      'daily-summary',
      {},
      {
        repeat: { pattern: '0 9 * * *', tz: 'Asia/Tehran' },
        jobId: 'repeat-daily-summary',
      },
    );
  }

  async onModuleDestroy(): Promise<void> {
    await Promise.all([
      this.webhookQueue?.close(),
      this.orderExpiryQueue?.close(),
      this.deviceTimeoutQueue?.close(),
    ]);
  }
}
