import { Module } from '@nestjs/common';
import { WebhookEndpointsController } from './webhook-endpoints.controller';
import { WebhookEndpointsService } from './webhook-endpoints.service';
import { WebhooksController } from './webhooks.controller';
import { WebhooksRepository } from './webhooks.repository';
import { WebhooksService } from './webhooks.service';

@Module({
  controllers: [WebhooksController, WebhookEndpointsController],
  providers: [WebhooksRepository, WebhooksService, WebhookEndpointsService],
  exports: [WebhooksService, WebhookEndpointsService],
})
export class WebhooksModule {}
