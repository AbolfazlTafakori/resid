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
import {
  ApiCookieAuth,
  ApiOperation,
  ApiSecurity,
  ApiTags,
} from '@nestjs/swagger';
import {
  createWebhookEndpointSchema,
  type PaymentLinkEventType,
  updateWebhookEndpointSchema,
} from '@resid/shared';
import {
  ClientIp,
  CurrentAdmin,
  CurrentMerchant,
  RequireScopes,
  Roles,
} from '../../common/decorators/auth.decorators';
import { AdminJwtGuard } from '../../common/guards/admin-jwt.guard';
import { MerchantHmacGuard } from '../../common/guards/merchant-hmac.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import type { AdminAuthContext, MerchantAuthContext } from '../../common/types/auth.types';
import { TenancyService } from '../../common/tenancy/tenancy.service';
import {
  adminCreateWebhookEndpointSchema,
  adminEndpointQuerySchema,
  type AdminEndpointQueryInput,
  CreateWebhookEndpointDto,
  type EventsQueryInput,
  eventsQuerySchema,
  UpdateWebhookEndpointDto,
} from './webhooks.dto';
import { WebhookEndpointsService } from './webhook-endpoints.service';

@Controller('v1')
export class WebhookEndpointsController {
  constructor(
    private readonly endpointsService: WebhookEndpointsService,
    private readonly tenancy: TenancyService,
  ) {}

  @Get('webhooks')
  @UseGuards(MerchantHmacGuard)
  @RequireScopes('orders:read')
  @ApiTags('webhooks')
  @ApiSecurity('merchant-hmac')
  @ApiOperation({ summary: 'List registered webhook endpoints for merchant' })
  async listMerchantEndpoints(@CurrentMerchant() merchant: MerchantAuthContext) {
    return this.endpointsService.listEndpointsForMerchant(merchant.merchantId);
  }

  @Post('webhooks')
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(MerchantHmacGuard)
  @RequireScopes('webhooks:manage')
  @ApiTags('webhooks')
  @ApiSecurity('merchant-hmac')
  @ApiOperation({ summary: 'Register a webhook endpoint and generate a signing secret (shown once)' })
  async createMerchantEndpoint(
    @CurrentMerchant() merchant: MerchantAuthContext,
    @Body(new ZodValidationPipe(createWebhookEndpointSchema)) body: CreateWebhookEndpointDto,
    @ClientIp() ip: string,
  ) {
    return this.endpointsService.createEndpoint({
      merchantId: merchant.merchantId,
      input: body,
      ip,
    });
  }

  @Patch('webhooks/:id')
  @UseGuards(MerchantHmacGuard)
  @RequireScopes('webhooks:manage')
  @ApiTags('webhooks')
  @ApiSecurity('merchant-hmac')
  @ApiOperation({ summary: 'Update or rotate secret of a webhook endpoint' })
  async updateMerchantEndpoint(
    @CurrentMerchant() merchant: MerchantAuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateWebhookEndpointSchema)) body: UpdateWebhookEndpointDto,
    @ClientIp() ip: string,
  ) {
    return this.endpointsService.updateEndpoint({
      endpointId: id,
      allowedMerchantIds: [merchant.merchantId],
      input: body,
      ip,
    });
  }

  @Delete('webhooks/:id')
  @UseGuards(MerchantHmacGuard)
  @RequireScopes('webhooks:manage')
  @ApiTags('webhooks')
  @ApiSecurity('merchant-hmac')
  @ApiOperation({ summary: 'Delete a webhook endpoint' })
  async deleteMerchantEndpoint(
    @CurrentMerchant() merchant: MerchantAuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @ClientIp() ip: string,
  ) {
    return this.endpointsService.deleteEndpoint({
      endpointId: id,
      allowedMerchantIds: [merchant.merchantId],
      ip,
    });
  }

  @Post('webhooks/:id/test')
  @HttpCode(HttpStatus.OK)
  @UseGuards(MerchantHmacGuard)
  @RequireScopes('webhooks:manage')
  @ApiTags('webhooks')
  @ApiSecurity('merchant-hmac')
  @ApiOperation({ summary: 'Dispatch a sample signed webhook.test event to endpoint' })
  async testMerchantEndpoint(
    @CurrentMerchant() merchant: MerchantAuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @ClientIp() ip: string,
  ) {
    return this.endpointsService.sendTestEvent({
      endpointId: id,
      allowedMerchantIds: [merchant.merchantId],
      ip,
    });
  }

  @Get('events')
  @UseGuards(MerchantHmacGuard)
  @RequireScopes('orders:read')
  @ApiTags('events')
  @ApiSecurity('merchant-hmac')
  @ApiOperation({ summary: 'List immutable outbox events for merchant' })
  async listMerchantEvents(
    @CurrentMerchant() merchant: MerchantAuthContext,
    @Query(new ZodValidationPipe(eventsQuerySchema)) query: EventsQueryInput,
  ) {
    return this.endpointsService.listEvents([merchant.merchantId], query, merchant.merchantId);
  }

  @Post('events/:id/replay')
  @HttpCode(HttpStatus.OK)
  @UseGuards(MerchantHmacGuard)
  @RequireScopes('orders:write')
  @ApiTags('events')
  @ApiSecurity('merchant-hmac')
  @ApiOperation({ summary: 'Re-enqueue all webhook deliveries for a specific event' })
  async replayMerchantEvent(
    @CurrentMerchant() merchant: MerchantAuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @ClientIp() ip: string,
  ) {
    return this.endpointsService.replayEvent({
      eventId: id,
      allowedMerchantIds: [merchant.merchantId],
      ip,
    });
  }

  @Get('admin/webhook-endpoints')
  @UseGuards(AdminJwtGuard, RolesGuard)
  @Roles('owner', 'admin', 'support')
  @ApiTags('admin/webhooks')
  @ApiCookieAuth('resid_access_token')
  async listAdminEndpoints(
    @CurrentAdmin() admin: AdminAuthContext,
    @Query(new ZodValidationPipe(adminEndpointQuerySchema)) query: AdminEndpointQueryInput,
  ) {
    return this.endpointsService.listEndpointsForAdmin(admin, query.merchant_id);
  }

  @Post('admin/webhook-endpoints')
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(AdminJwtGuard, RolesGuard)
  @Roles('owner', 'admin')
  @ApiTags('admin/webhooks')
  @ApiCookieAuth('resid_access_token')
  async createAdminEndpoint(
    @CurrentAdmin() admin: AdminAuthContext,
    @Body(new ZodValidationPipe(adminCreateWebhookEndpointSchema))
    body: { merchant_id?: string; url: string; events: PaymentLinkEventType[]; description?: string; active: boolean },
    @ClientIp() ip: string,
  ) {
    const allowedIds = admin.memberships.map((m) => m.merchantId);
    const merchantId =
      (await this.tenancy.resolveMerchantScope(body.merchant_id, allowedIds)) ?? allowedIds[0];
    if (!merchantId) {
      throw new Error('No accessible merchant');
    }
    return this.endpointsService.createEndpoint({
      merchantId,
      input: body,
      actorUserId: admin.userId,
      ip,
    });
  }

  @Patch('admin/webhook-endpoints/:id')
  @UseGuards(AdminJwtGuard, RolesGuard)
  @Roles('owner', 'admin')
  @ApiTags('admin/webhooks')
  @ApiCookieAuth('resid_access_token')
  async updateAdminEndpoint(
    @CurrentAdmin() admin: AdminAuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateWebhookEndpointSchema)) body: UpdateWebhookEndpointDto,
    @ClientIp() ip: string,
  ) {
    return this.endpointsService.updateEndpoint({
      endpointId: id,
      allowedMerchantIds: admin.memberships.map((m) => m.merchantId),
      input: body,
      actorUserId: admin.userId,
      ip,
    });
  }

  @Delete('admin/webhook-endpoints/:id')
  @UseGuards(AdminJwtGuard, RolesGuard)
  @Roles('owner', 'admin')
  @ApiTags('admin/webhooks')
  @ApiCookieAuth('resid_access_token')
  async deleteAdminEndpoint(
    @CurrentAdmin() admin: AdminAuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @ClientIp() ip: string,
  ) {
    return this.endpointsService.deleteEndpoint({
      endpointId: id,
      allowedMerchantIds: admin.memberships.map((m) => m.merchantId),
      actorUserId: admin.userId,
      ip,
    });
  }

  @Post('admin/webhook-endpoints/:id/test')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AdminJwtGuard, RolesGuard)
  @Roles('owner', 'admin')
  @ApiTags('admin/webhooks')
  @ApiCookieAuth('resid_access_token')
  async testAdminEndpoint(
    @CurrentAdmin() admin: AdminAuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @ClientIp() ip: string,
  ) {
    return this.endpointsService.sendTestEvent({
      endpointId: id,
      allowedMerchantIds: admin.memberships.map((m) => m.merchantId),
      actorUserId: admin.userId,
      ip,
    });
  }

  @Get('admin/events')
  @UseGuards(AdminJwtGuard, RolesGuard)
  @Roles('owner', 'admin', 'support')
  @ApiTags('admin/webhooks')
  @ApiCookieAuth('resid_access_token')
  async listAdminEvents(
    @CurrentAdmin() admin: AdminAuthContext,
    @Query(new ZodValidationPipe(eventsQuerySchema)) query: EventsQueryInput,
  ) {
    return this.endpointsService.listEvents(
      admin.memberships.map((m) => m.merchantId),
      query,
    );
  }

  @Post('admin/events/:id/replay')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AdminJwtGuard, RolesGuard)
  @Roles('owner', 'admin')
  @ApiTags('admin/webhooks')
  @ApiCookieAuth('resid_access_token')
  async replayAdminEvent(
    @CurrentAdmin() admin: AdminAuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @ClientIp() ip: string,
  ) {
    return this.endpointsService.replayEvent({
      eventId: id,
      allowedMerchantIds: admin.memberships.map((m) => m.merchantId),
      actorUserId: admin.userId,
      ip,
    });
  }
}
