import { Module } from '@nestjs/common';
import { CommonModule } from './common/common.module';
import { AlertsModule } from './modules/alerts/alerts.module';
import { ApiKeysModule } from './modules/api-keys/api-keys.module';
import { AppReleasesModule } from './modules/app-releases/app-releases.module';
import { AuditModule } from './modules/audit/audit.module';
import { AuthModule } from './modules/auth/auth.module';
import { BankPatternsModule } from './modules/bank-patterns/bank-patterns.module';
import { BrandsModule } from './modules/brands/brands.module';
import { CardsModule } from './modules/cards/cards.module';
import { DevicesModule } from './modules/devices/devices.module';
import { HealthModule } from './modules/health/health.module';
import { IngestModule } from './modules/ingest/ingest.module';
import { MerchantPortalModule } from './modules/merchant-portal/merchant-portal.module';
import { MerchantsModule } from './modules/merchants/merchants.module';
import { OrdersModule } from './modules/orders/orders.module';
import { PaymentLinksModule } from './modules/payment-links/payment-links.module';
import { PaymentPagesModule } from './modules/payment-pages/payment-pages.module';
import { TelegramModule } from './modules/telegram/telegram.module';
import { PlansModule } from './modules/plans/plans.module';
import { ReportsModule } from './modules/reports/reports.module';
import { SenderProposalsModule } from './modules/sender-proposals/sender-proposals.module';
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
    PaymentPagesModule,
    TelegramModule,
    IngestModule,
    WebhooksModule,
    UnmatchedModule,
    AppReleasesModule,
    PlansModule,
    BrandsModule,
    SenderProposalsModule,
    MerchantPortalModule,
    ReportsModule,
    HealthModule,
  ],
})
export class AppModule {}
