import { CryptoService } from './crypto.service';
import { OrdersModule } from '../orders/orders.module';
import { Module } from '@nestjs/common';
import { PaymentLinksModule } from '../payment-links/payment-links.module';
import { PaymentPagesController } from './payment-pages.controller';
import { PaymentPagesRepository } from './payment-pages.repository';
import { PaymentPagesService } from './payment-pages.service';

@Module({
  imports: [PaymentLinksModule, OrdersModule],
  controllers: [PaymentPagesController],
  providers: [CryptoService, PaymentPagesRepository, PaymentPagesService],
})
export class PaymentPagesModule {}
