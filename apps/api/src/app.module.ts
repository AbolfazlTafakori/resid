import { Module } from '@nestjs/common';
import { CommonModule } from './common/common.module';
import { AlertsModule } from './modules/alerts/alerts.module';
import { ApiKeysModule } from './modules/api-keys/api-keys.module';
import { AppReleasesModule } from './modules/app-releases/app-releases.module';
import { AuditModule } from './modules/audit/audit.module';
import { AuthModule } from './modules/auth/auth.module';
import { BankPatternsModule } from './modules/bank-patterns/bank-patterns.module';
import { CardsModule } from './modules/cards/cards.module';
import { DevicesModule } from './modules/devices/devices.module';
import { HealthModule } from './modules/health/health.module';
import { IngestModule } from './modules/ingest/ingest.module';
import { MerchantsModule } from './modules/merchants/merchants.module';
import { OrdersModule } from './modules/orders/orders.module';
import { PaymentLinksModule } from './modules/payment-links/payment-links.module';
import { UnmatchedModule } from './modules/unmatched/unmatched.module';
import { UsersModule } from './modules/users/users.module';
import { WebhooksModule } from './modules/webhooks/webhooks.module';
import { WorkerModule } from './worker/worker.module';

@Module({
  imports: [
    CommonModule,
    AlertsModule,
    AuditModule,
    WorkerModule,
    AuthModule,
    MerchantsModule,
    UsersModule,
    ApiKeysModule,
    CardsModule,
    DevicesModule,
    BankPatternsModule,
    OrdersModule,
    PaymentLinksModule,
    IngestModule,
    WebhooksModule,
    UnmatchedModule,
    AppReleasesModule,
    HealthModule,
  ],
})
export class AppModule {}
