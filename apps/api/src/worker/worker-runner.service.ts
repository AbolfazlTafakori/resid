import {
  Injectable,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { type Job, Worker } from 'bullmq';
import { AppConfigService } from '../common/config/app-config.service';
import { PinoLoggerService } from '../common/logger/pino-logger.service';
import { RedisService } from '../common/redis/redis.service';
import {
  type AdminNotificationJobData,
  computeOutboxRetryDelayMs,
  type OrderExpiryJobData,
  QUEUE_NAMES,
  QueueService,
  type WebhookDeliveryJobData,
} from './queue.service';
import { WorkerProcessorsService } from './worker-processors.service';

@Injectable()
export class WorkerRunnerService implements OnModuleInit, OnModuleDestroy {
  private readonly workers: Worker[] = [];

  constructor(
    private readonly config: AppConfigService,
    private readonly redis: RedisService,
    private readonly queueService: QueueService,
    private readonly processors: WorkerProcessorsService,
    private readonly logger: PinoLoggerService,
  ) {}

  private createDeviceWorker(): Worker<AdminNotificationJobData | Record<string, unknown>> {
    return new Worker<AdminNotificationJobData | Record<string, unknown>>(
      QUEUE_NAMES.DEVICE_TIMEOUT,
      async (job) => {
        if (job.name === 'admin-alert') {
          const alert = job.data as AdminNotificationJobData;
          this.logger.warn('admin_notification_alert', { ...alert });
          return;
        }
        if (job.name === 'evaluate-alerts') {
          await this.processors.alertsService.evaluateRules();
          await this.processors.webhookProcessor.requeueMissingCryptoDeliveries(this.queueService);
          return;
        }
        if (job.name === 'daily-summary') {
          await this.processors.alertsService.runDailySummary();
          return;
        }
        await this.processors.deviceTimeoutProcessor.scanTimedOutDevices();
      },
      {
        connection: this.redis.createBullMqConnection(),
        concurrency: 2,
      },
    );
  }

  async onModuleInit(): Promise<void> {
    if (!this.config.env.RUN_WORKERS) {
      return;
    }

    const webhookWorker = new Worker<WebhookDeliveryJobData>(
      QUEUE_NAMES.WEBHOOK_DELIVERY,
      async (job: Job<WebhookDeliveryJobData>) => {
        await this.processors.webhookProcessor.processDelivery(
          job.data.deliveryId,
          job.attemptsMade + 1,
          job.opts.attempts ?? 5,
        );
      },
      {
        connection: this.redis.createBullMqConnection(),
        concurrency: 5,
        settings: {
          backoffStrategy: (attemptsMade: number, type?: string) => {
            if (type === 'resid-outbox') {
              return computeOutboxRetryDelayMs(attemptsMade, this.config.env.WEBHOOK_BACKOFF_MS);
            }
            return this.config.env.WEBHOOK_BACKOFF_MS * 2 ** Math.max(0, attemptsMade - 1);
          },
        },
      },
    );

    const expiryWorker = new Worker<OrderExpiryJobData>(
      QUEUE_NAMES.ORDER_EXPIRY,
      async (job: Job<OrderExpiryJobData>) => {
        if (job.data.orderId) {
          await this.processors.orderExpiryProcessor.expireOrderById(job.data.orderId);
          return;
        }
        await this.processors.orderExpiryProcessor.processExpiries();
      },
      {
        connection: this.redis.createBullMqConnection(),
        concurrency: 2,
      },
    );

    this.workers.push(webhookWorker, expiryWorker, this.createDeviceWorker());
    await this.queueService.registerRepeatableJobs().catch((err: unknown) => {
      this.logger.warn('Failed to register repeatable BullMQ jobs on startup', {
        error: err instanceof Error ? err.message : String(err),
      });
    });
  }

  async onModuleDestroy(): Promise<void> {
    await Promise.all(this.workers.map((w) => w.close()));
  }
}
