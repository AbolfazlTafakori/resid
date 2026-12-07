import { Global, Module } from '@nestjs/common';
import { DeviceTimeoutProcessor } from './device-timeout.processor';
import { OrderEffectsService } from './order-effects.service';
import { OrderExpiryProcessor } from './order-expiry.processor';
import { QueueService } from './queue.service';
import { WebhookDeliveryProcessor } from './webhook-delivery.processor';
import { WorkerProcessorsService } from './worker-processors.service';
import { WorkerRunnerService } from './worker-runner.service';

@Global()
@Module({
  providers: [
    QueueService,
    OrderEffectsService,
    WebhookDeliveryProcessor,
    OrderExpiryProcessor,
    DeviceTimeoutProcessor,
    WorkerProcessorsService,
    WorkerRunnerService,
  ],
  exports: [
    QueueService,
    OrderEffectsService,
    WebhookDeliveryProcessor,
    OrderExpiryProcessor,
    DeviceTimeoutProcessor,
    WorkerProcessorsService,
  ],
})
export class WorkerModule {}
