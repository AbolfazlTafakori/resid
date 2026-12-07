import { Injectable } from '@nestjs/common';
import { AlertsService } from '../modules/alerts/alerts.service';
import { DeviceTimeoutProcessor } from './device-timeout.processor';
import { OrderExpiryProcessor } from './order-expiry.processor';
import { WebhookDeliveryProcessor } from './webhook-delivery.processor';

@Injectable()
export class WorkerProcessorsService {
  constructor(
    readonly webhookProcessor: WebhookDeliveryProcessor,
    readonly orderExpiryProcessor: OrderExpiryProcessor,
    readonly deviceTimeoutProcessor: DeviceTimeoutProcessor,
    readonly alertsService: AlertsService,
  ) {}
}
