import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { IngestModule } from '../ingest/ingest.module';
import { OrdersModule } from '../orders/orders.module';
import { PaymentLinksController } from './payment-links.controller';
import { PaymentLinksRepository } from './payment-links.repository';
import { PaymentLinksAdminService } from './payment-links-admin.service';
import { PaymentLinksPublicService } from './payment-links-public.service';
import { PaymentLinksService } from './payment-links.service';

@Module({
  imports: [OrdersModule, IngestModule, AuditModule],
  controllers: [PaymentLinksController],
  providers: [
    PaymentLinksRepository,
    PaymentLinksService,
    PaymentLinksPublicService,
    PaymentLinksAdminService,
  ],
  exports: [PaymentLinksService, PaymentLinksPublicService],
})
export class PaymentLinksModule {}
