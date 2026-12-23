import { Module } from '@nestjs/common';
import { PaymentLinksModule } from '../payment-links/payment-links.module';
import { TelegramClient } from './telegram.client';
import { TelegramController } from './telegram.controller';
import { TelegramRepository } from './telegram.repository';
import { TelegramService } from './telegram.service';

@Module({
  imports: [PaymentLinksModule],
  controllers: [TelegramController],
  providers: [TelegramRepository, TelegramClient, TelegramService],
  exports: [TelegramService],
})
export class TelegramModule {}
