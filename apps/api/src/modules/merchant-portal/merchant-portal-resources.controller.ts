import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  type CreateApiKeyInput,
  createApiKeySchema,
  type CreateCardInput,
  createCardSchema,
  type CreateDevicePairingInput,
  createDevicePairingSchema,
  type CreateWebhookEndpointInput,
  createWebhookEndpointSchema,
  type UpdateCardInput,
  updateCardSchema,
  type UpdateWebhookEndpointInput,
  updateWebhookEndpointSchema,
} from '@resid/shared';
import {
  ClientIp,
  CurrentAdmin,
  CurrentMerchantScope,
} from '../../common/decorators/auth.decorators';
import { AdminJwtGuard } from '../../common/guards/admin-jwt.guard';
import { TenancyGuard } from '../../common/guards/tenancy.guard';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import type { AdminAuthContext } from '../../common/types/auth.types';
import { ApiKeysService } from '../api-keys/api-keys.service';
import { CardsService } from '../cards/cards.service';
import { DevicesService } from '../devices/devices.service';
import { WebhookEndpointsService } from '../webhooks/webhook-endpoints.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  type DevOverrideToggleInput,
  devOverrideToggleSchema,
  type PortalCardsQuery,
  portalCardsQuerySchema,
  type PortalDevicesQuery,
  portalDevicesQuerySchema,
  type PortalEventsQuery,
  portalEventsQuerySchema,
  type PortalWebhooksQuery,
  portalWebhooksQuerySchema,
} from './merchant-portal.dto';
import { buildMerchantScopedAdminContext } from './merchant-portal.service';

@ApiTags('merchant-portal')
@ApiCookieAuth('resid_access_token')
@Controller('v1/merchant')
@UseGuards(AdminJwtGuard, TenancyGuard)
export class MerchantPortalResourcesController {
  constructor(
    private readonly cardsService: CardsService,
    private readonly devicesService: DevicesService,
    private readonly apiKeysService: ApiKeysService,
    private readonly webhooksService: WebhooksService,
    private readonly endpointsService: WebhookEndpointsService,
  ) {}

  @Get('cards')
  async listCards(
    @CurrentAdmin() admin: AdminAuthContext,
    @CurrentMerchantScope() merchantId: string,
    @Query(new ZodValidationPipe(portalCardsQuerySchema)) query: PortalCardsQuery,
  ) {
    return this.cardsService.list(buildMerchantScopedAdminContext(admin, merchantId), merchantId, query);
  }

  @Post('cards')
  @HttpCode(HttpStatus.CREATED)
  async createCard(
    @CurrentAdmin() admin: AdminAuthContext,
    @CurrentMerchantScope() merchantId: string,
    @Body(new ZodValidationPipe(createCardSchema)) body: CreateCardInput,
    @ClientIp() ip: string,
  ) {
    return this.cardsService.create(buildMerchantScopedAdminContext(admin, merchantId), merchantId, body, ip);
  }

  @Patch('cards/:id')
  async updateCard(
    @CurrentAdmin() admin: AdminAuthContext,
    @CurrentMerchantScope() merchantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateCardSchema)) body: UpdateCardInput,
    @ClientIp() ip: string,
  ) {
    return this.cardsService.update(
      buildMerchantScopedAdminContext(admin, merchantId),
      merchantId,
      id,
      body,
      ip,
    );
  }

  @Delete('cards/:id')
  async removeCard(
    @CurrentAdmin() admin: AdminAuthContext,
    @CurrentMerchantScope() merchantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @ClientIp() ip: string,
  ) {
    return this.cardsService.remove(
      buildMerchantScopedAdminContext(admin, merchantId),
      merchantId,
      id,
      ip,
    );
  }

  @Get('devices')
  async listDevices(
    @CurrentAdmin() admin: AdminAuthContext,
    @CurrentMerchantScope() merchantId: string,
    @Query(new ZodValidationPipe(portalDevicesQuerySchema)) query: PortalDevicesQuery,
  ) {
    return this.devicesService.list(
      buildMerchantScopedAdminContext(admin, merchantId),
      { ...query, merchant_id: merchantId },
      merchantId,
    );
  }

  @Post('devices')
  @HttpCode(HttpStatus.CREATED)
  async createDevice(
    @CurrentAdmin() admin: AdminAuthContext,
    @CurrentMerchantScope() merchantId: string,
    @Body(new ZodValidationPipe(createDevicePairingSchema)) body: CreateDevicePairingInput,
    @ClientIp() ip: string,
  ) {
    return this.devicesService.createPairing(
      buildMerchantScopedAdminContext(admin, merchantId),
      merchantId,
      body,
      ip,
    );
  }

  @Post('devices/:id/disable')
  @HttpCode(HttpStatus.OK)
  async disableDevice(
    @CurrentAdmin() admin: AdminAuthContext,
    @CurrentMerchantScope() merchantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @ClientIp() ip: string,
  ) {
    return this.devicesService.setStatus(
      buildMerchantScopedAdminContext(admin, merchantId),
      id,
      'disabled',
      ip,
    );
  }

  @Post('devices/:id/enable')
  @HttpCode(HttpStatus.OK)
  async enableDevice(
    @CurrentAdmin() admin: AdminAuthContext,
    @CurrentMerchantScope() merchantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @ClientIp() ip: string,
  ) {
    return this.devicesService.setStatus(
      buildMerchantScopedAdminContext(admin, merchantId),
      id,
      'active',
      ip,
    );
  }

  @Post('devices/:id/re-pair')
  @HttpCode(HttpStatus.OK)
  async rePairDevice(
    @CurrentAdmin() admin: AdminAuthContext,
    @CurrentMerchantScope() merchantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @ClientIp() ip: string,
  ) {
    return this.devicesService.rePair(buildMerchantScopedAdminContext(admin, merchantId), id, ip);
  }

  @Get('devices/:id/diagnostics')
  async deviceDiagnostics(
    @CurrentAdmin() admin: AdminAuthContext,
    @CurrentMerchantScope() merchantId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.devicesService.getDiagnosticBundle(
      buildMerchantScopedAdminContext(admin, merchantId),
      id,
    );
  }

  @Post('devices/:id/dev-override')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Self-toggle developer HTTP override on merchant own test device' })
  async toggleDevOverride(
    @CurrentAdmin() admin: AdminAuthContext,
    @CurrentMerchantScope() merchantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(devOverrideToggleSchema)) body: DevOverrideToggleInput,
    @ClientIp() ip: string,
  ) {
    return this.devicesService.setDevOverride(
      buildMerchantScopedAdminContext(admin, merchantId),
      id,
      body.enabled,
      ip,
    );
  }

  @Get('webhooks/endpoints')
  async listEndpoints(@CurrentMerchantScope() merchantId: string) {
    return this.endpointsService.listEndpointsForMerchant(merchantId);
  }

  @Post('webhooks/endpoints')
  @HttpCode(HttpStatus.CREATED)
  async createEndpoint(
    @CurrentAdmin() admin: AdminAuthContext,
    @CurrentMerchantScope() merchantId: string,
    @Body(new ZodValidationPipe(createWebhookEndpointSchema)) body: CreateWebhookEndpointInput,
    @ClientIp() ip: string,
  ) {
    return this.endpointsService.createEndpoint({
      merchantId,
      input: body,
      actorUserId: admin.userId,
      ip,
    });
  }

  @Patch('webhooks/endpoints/:id')
  async updateEndpoint(
    @CurrentAdmin() admin: AdminAuthContext,
    @CurrentMerchantScope() merchantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateWebhookEndpointSchema)) body: UpdateWebhookEndpointInput,
    @ClientIp() ip: string,
  ) {
    return this.endpointsService.updateEndpoint({
      endpointId: id,
      allowedMerchantIds: [merchantId],
      input: body,
      actorUserId: admin.userId,
      ip,
    });
  }

  @Delete('webhooks/endpoints/:id')
  async deleteEndpoint(
    @CurrentAdmin() admin: AdminAuthContext,
    @CurrentMerchantScope() merchantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @ClientIp() ip: string,
  ) {
    return this.endpointsService.deleteEndpoint({
      endpointId: id,
      allowedMerchantIds: [merchantId],
      actorUserId: admin.userId,
      ip,
    });
  }

  @Post('webhooks/endpoints/:id/test')
  @HttpCode(HttpStatus.OK)
  async testEndpoint(
    @CurrentAdmin() admin: AdminAuthContext,
    @CurrentMerchantScope() merchantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @ClientIp() ip: string,
  ) {
    return this.endpointsService.sendTestEvent({
      endpointId: id,
      allowedMerchantIds: [merchantId],
      actorUserId: admin.userId,
      ip,
    });
  }

  @Get('webhooks/deliveries')
  async listDeliveries(
    @CurrentAdmin() admin: AdminAuthContext,
    @CurrentMerchantScope() merchantId: string,
    @Query(new ZodValidationPipe(portalWebhooksQuerySchema)) query: PortalWebhooksQuery,
  ) {
    return this.webhooksService.list(
      buildMerchantScopedAdminContext(admin, merchantId),
      { ...query, merchant_id: merchantId },
      merchantId,
    );
  }

  @Get('webhooks/events')
  async listEvents(
    @CurrentMerchantScope() merchantId: string,
    @Query(new ZodValidationPipe(portalEventsQuerySchema)) query: PortalEventsQuery,
  ) {
    return this.endpointsService.listEvents([merchantId], query, merchantId);
  }

  @Post('webhooks/deliveries/:id/replay')
  @HttpCode(HttpStatus.OK)
  async replayDelivery(
    @CurrentAdmin() admin: AdminAuthContext,
    @CurrentMerchantScope() merchantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @ClientIp() ip: string,
  ) {
    return this.webhooksService.replay(buildMerchantScopedAdminContext(admin, merchantId), id, ip);
  }

  @Post('webhooks/events/:id/replay')
  @HttpCode(HttpStatus.OK)
  async replayEvent(
    @CurrentAdmin() admin: AdminAuthContext,
    @CurrentMerchantScope() merchantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @ClientIp() ip: string,
  ) {
    return this.endpointsService.replayEvent({
      eventId: id,
      allowedMerchantIds: [merchantId],
      actorUserId: admin.userId,
      ip,
    });
  }

  @Get('api-keys')
  async listApiKeys(
    @CurrentAdmin() admin: AdminAuthContext,
    @CurrentMerchantScope() merchantId: string,
  ) {
    return this.apiKeysService.list(buildMerchantScopedAdminContext(admin, merchantId), merchantId);
  }

  @Post('api-keys')
  @HttpCode(HttpStatus.CREATED)
  async createApiKey(
    @CurrentAdmin() admin: AdminAuthContext,
    @CurrentMerchantScope() merchantId: string,
    @Body(new ZodValidationPipe(createApiKeySchema)) body: CreateApiKeyInput,
    @ClientIp() ip: string,
  ) {
    return this.apiKeysService.issue(
      buildMerchantScopedAdminContext(admin, merchantId),
      merchantId,
      body,
      ip,
    );
  }

  @Post('api-keys/:id/rotate')
  @HttpCode(HttpStatus.OK)
  async rotateApiKey(
    @CurrentAdmin() admin: AdminAuthContext,
    @CurrentMerchantScope() merchantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @ClientIp() ip: string,
  ) {
    return this.apiKeysService.rotate(
      buildMerchantScopedAdminContext(admin, merchantId),
      merchantId,
      id,
      ip,
    );
  }

  @Post('api-keys/:id/revoke')
  @HttpCode(HttpStatus.OK)
  async revokeApiKey(
    @CurrentAdmin() admin: AdminAuthContext,
    @CurrentMerchantScope() merchantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @ClientIp() ip: string,
  ) {
    return this.apiKeysService.revoke(
      buildMerchantScopedAdminContext(admin, merchantId),
      merchantId,
      id,
      ip,
    );
  }
}
