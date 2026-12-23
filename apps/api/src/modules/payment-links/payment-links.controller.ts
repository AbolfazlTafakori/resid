import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiHeader,
  ApiOkResponse,
  ApiOperation,
  ApiSecurity,
  ApiTags,
} from '@nestjs/swagger';
import {
  createPaymentLinkSchema,
  PUBLIC_LINK_CANCEL_RATE_LIMIT_PER_MIN,
  PUBLIC_LINK_POLL_RATE_LIMIT_PER_MIN,
  PUBLIC_LINK_RATE_LIMIT_PER_MIN,
} from '@resid/shared';
import type { Request, Response } from 'express';
import { AppConfigService } from '../../common/config/app-config.service';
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
import {
  CreatePaymentLinkDto,
  CreatePaymentLinkResponseDto,
  PaymentLinksQueryDto,
  paymentLinksQuerySchema,
  type PublicPollQueryInput,
  publicPollQuerySchema,
} from './payment-links.dto';
import { PaymentLinksAdminService } from './payment-links-admin.service';
import { PaymentLinksPublicService } from './payment-links-public.service';
import { PaymentLinksService } from './payment-links.service';

@Controller('v1')
export class PaymentLinksController {
  constructor(
    private readonly paymentLinksService: PaymentLinksService,
    private readonly publicService: PaymentLinksPublicService,
    private readonly adminService: PaymentLinksAdminService,
    private readonly config: AppConfigService,
  ) {}

  @Post('payment-links')
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(MerchantHmacGuard)
  @RequireScopes('payment_links:write')
  @ApiTags('payment-links')
  @ApiSecurity('merchant-hmac')
  @ApiHeader({ name: 'X-Idempotency-Key', required: false })
  @ApiOperation({ summary: 'Create a checkout payment link and reserve a unique Rial order' })
  @ApiOkResponse({ type: CreatePaymentLinkResponseDto })
  async create(
    @CurrentMerchant() merchant: MerchantAuthContext,
    @Body(new ZodValidationPipe(createPaymentLinkSchema)) body: CreatePaymentLinkDto,
    @Headers('x-idempotency-key') idempotencyKey?: string,
  ): Promise<CreatePaymentLinkResponseDto> {
    return this.paymentLinksService.createLink(merchant, body, idempotencyKey);
  }

  @Get('payment-links')
  @UseGuards(MerchantHmacGuard)
  @RequireScopes('orders:read')
  @ApiTags('payment-links')
  @ApiSecurity('merchant-hmac')
  @ApiOperation({ summary: 'List paginated payment links for merchant' })
  async listMerchant(
    @CurrentMerchant() merchant: MerchantAuthContext,
    @Query(new ZodValidationPipe(paymentLinksQuerySchema)) query: PaymentLinksQueryDto,
  ) {
    return this.paymentLinksService.listLinks([merchant.merchantId], query, merchant.merchantId);
  }

  @Get('payment-links/:id')
  @UseGuards(MerchantHmacGuard)
  @RequireScopes('orders:read')
  @ApiTags('payment-links')
  @ApiSecurity('merchant-hmac')
  @ApiOperation({ summary: 'Get payment link detail, events timeline, and deliveries' })
  async getMerchantOne(
    @CurrentMerchant() merchant: MerchantAuthContext,
    @Param('id') publicId: string,
  ) {
    return this.paymentLinksService.getScopedDetail([merchant.merchantId], publicId);
  }

  @Get('payment-links/:id/status')
  @UseGuards(MerchantHmacGuard)
  @RequireScopes('orders:read')
  @ApiTags('payment-links')
  @ApiSecurity('merchant-hmac')
  @ApiOperation({ summary: 'Lightweight payment link status polling endpoint for bots' })
  async getMerchantStatus(
    @CurrentMerchant() merchant: MerchantAuthContext,
    @Param('id') publicId: string,
  ) {
    return this.paymentLinksService.getMerchantLinkStatus(merchant.merchantId, publicId);
  }

  @Post('payment-links/:id/cancel')
  @HttpCode(HttpStatus.OK)
  @UseGuards(MerchantHmacGuard)
  @RequireScopes('orders:write')
  @ApiTags('payment-links')
  @ApiSecurity('merchant-hmac')
  @ApiOperation({ summary: 'Cancel a pending payment link and its reserved order' })
  async cancelMerchant(
    @CurrentMerchant() merchant: MerchantAuthContext,
    @Param('id') publicId: string,
  ) {
    return this.paymentLinksService.cancelMerchantLink(merchant, publicId);
  }

  @Get('public/payment-links/:id')
  @ApiTags('public')
  @ApiOperation({ summary: 'Public rate-limited checkout view of a payment link (no PII/secrets)' })
  async getPublic(
    @Param('id') publicId: string,
    @ClientIp() ip: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.publicService.enforcePublicRateLimit(
      res,
      `pub-pl:${ip}`,
      PUBLIC_LINK_RATE_LIMIT_PER_MIN,
    );
    return this.publicService.getPublicLink(publicId);
  }

  @Get('public/payment-links/:id/poll')
  @ApiTags('public')
  @ApiOperation({ summary: 'Public long-poll status endpoint (returns on change or 204 after 25s)' })
  async pollPublic(
    @Param('id') publicId: string,
    @Query(new ZodValidationPipe(publicPollQuerySchema)) query: PublicPollQueryInput,
    @ClientIp() ip: string,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.publicService.enforcePublicRateLimit(
      res,
      `pub-poll:${ip}`,
      PUBLIC_LINK_POLL_RATE_LIMIT_PER_MIN,
    );
    const result = await this.publicService.pollPublicLink({
      publicId,
      ...(query.after ? { after: query.after } : {}),
      ...(query.wait_ms ? { waitMs: query.wait_ms } : {}),
      abortedSignal: {
        get aborted() {
          return req.destroyed || req.closed;
        },
        onAbort: (cb: () => void) => {
          req.once('close', cb);
        },
      },
    });
    if (!result) {
      res.status(HttpStatus.NO_CONTENT);
      return;
    }
    return result;
  }

  @Post('public/payment-links/:id/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiTags('public')
  @ApiOperation({ summary: 'Customer cancels a pending payment link from the checkout page' })
  async cancelPublic(
    @Param('id') publicId: string,
    @ClientIp() ip: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.publicService.enforcePublicRateLimit(
      res,
      `pub-cancel:${ip}`,
      PUBLIC_LINK_CANCEL_RATE_LIMIT_PER_MIN,
    );
    return this.paymentLinksService.cancelByCustomer(publicId);
  }

  @Get('admin/payment-links')
  @UseGuards(AdminJwtGuard, RolesGuard)
  @Roles('owner', 'admin', 'support')
  @ApiTags('admin/payment-links')
  @ApiCookieAuth('resid_access_token')
  async listAdmin(
    @CurrentAdmin() admin: AdminAuthContext,
    @Query(new ZodValidationPipe(paymentLinksQuerySchema)) query: PaymentLinksQueryDto,
  ) {
    return this.paymentLinksService.listLinks(
      admin.memberships.map((m) => m.merchantId),
      query,
    );
  }

  @Get('admin/payment-links/:id')
  @UseGuards(AdminJwtGuard, RolesGuard)
  @Roles('owner', 'admin', 'support')
  @ApiTags('admin/payment-links')
  @ApiCookieAuth('resid_access_token')
  async getAdminOne(@CurrentAdmin() admin: AdminAuthContext, @Param('id') publicId: string) {
    return this.paymentLinksService.getScopedDetail(
      admin.memberships.map((m) => m.merchantId),
      publicId,
    );
  }

  @Post('admin/payment-links/:id/cancel')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AdminJwtGuard, RolesGuard)
  @Roles('owner', 'admin')
  @ApiTags('admin/payment-links')
  @ApiCookieAuth('resid_access_token')
  async cancelAdmin(
    @CurrentAdmin() admin: AdminAuthContext,
    @Param('id') publicId: string,
    @ClientIp() ip: string,
  ) {
    return this.adminService.cancelAdminLink(admin, publicId, ip);
  }

  @Post('admin/payment-links/:id/simulate')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AdminJwtGuard, RolesGuard)
  @Roles('owner', 'admin')
  @ApiTags('admin/payment-links')
  @ApiCookieAuth('resid_access_token')
  @ApiOperation({ summary: 'Env-gated sandbox helper injecting matching synthetic SMS via ingest' })
  async simulatePayment(
    @CurrentAdmin() admin: AdminAuthContext,
    @Param('id') publicId: string,
    @ClientIp() ip: string,
  ) {
    return this.adminService.simulatePayment(admin, publicId, ip);
  }

  @Get('admin/system/features')
  @UseGuards(AdminJwtGuard, RolesGuard)
  @Roles('owner', 'admin', 'support')
  @ApiTags('admin/payment-links')
  @ApiCookieAuth('resid_access_token')
  getAdminFeatures() {
    return {
      simulate_payment_enabled: this.config.env.ALLOW_SIMULATE_PAYMENT,
    };
  }
}
