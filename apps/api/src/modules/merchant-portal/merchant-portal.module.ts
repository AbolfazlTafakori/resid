import { Module } from '@nestjs/common';
import { ApiKeysModule } from '../api-keys/api-keys.module';
import { AppReleasesModule } from '../app-releases/app-releases.module';
import { BrandsModule } from '../brands/brands.module';
import { CardsModule } from '../cards/cards.module';
import { DevicesModule } from '../devices/devices.module';
import { IngestModule } from '../ingest/ingest.module';
import { OrdersModule } from '../orders/orders.module';
import { PlansModule } from '../plans/plans.module';
import { SenderProposalsModule } from '../sender-proposals/sender-proposals.module';
import { UnmatchedModule } from '../unmatched/unmatched.module';
import { WebhooksModule } from '../webhooks/webhooks.module';
import { MerchantPortalController } from './merchant-portal.controller';
import { MerchantPortalService } from './merchant-portal.service';
import { MerchantPortalOpsController } from './merchant-portal-ops.controller';
import { MerchantPortalReplayService } from './merchant-portal-replay.service';
import { MerchantPortalResourcesController } from './merchant-portal-resources.controller';

@Module({
  imports: [
    OrdersModule,
    IngestModule,
    UnmatchedModule,
    CardsModule,
    DevicesModule,
    ApiKeysModule,
    WebhooksModule,
    PlansModule,
    BrandsModule,
    SenderProposalsModule,
    AppReleasesModule,
  ],
  controllers: [
    MerchantPortalController,
    MerchantPortalOpsController,
    MerchantPortalResourcesController,
  ],
  providers: [MerchantPortalService, MerchantPortalReplayService],
})
export class MerchantPortalModule {}
