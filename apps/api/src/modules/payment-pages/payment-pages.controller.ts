import {
  BadRequestException,
  Body,
  ForbiddenException,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiSecurity, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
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
import { TenancyService } from '../../common/tenancy/tenancy.service';
import type { AdminAuthContext } from '../../common/types/auth.types';
import type { MerchantAuthContext } from '../../common/types/auth.types';
import { PaymentLinksPublicService } from '../payment-links/payment-links-public.service';
import { CreatePaymentPageDto, StartPaymentDto } from './payment-pages.dto';
import { CryptoService } from './crypto.service';
import { PaymentPagesService } from './payment-pages.service';

/** Reading a page is cheap; it may be refreshed freely. */
const VIEW_LIMIT_PER_MIN = 60;
/**
 * Starting a payment is not cheap: each one reserves a unique amount on a card, and a card holds
 * only so many at once. Left open, one impatient payer — or one script — could use up the amounts a
 * shop needs for its real customers. Far above what any person types, far below what would hurt.
 */
const START_LIMIT_PER_MIN = 6;

@Controller('v1')
export class PaymentPagesController {
  constructor(
    private readonly pages: PaymentPagesService,
    private readonly publicService: PaymentLinksPublicService,
    private readonly tenancy: TenancyService,
    private readonly crypto: CryptoService,
  ) {}

  /**
   * Which shop an admin's action lands on. A payment page is a shop's own standing address, so it
   * is made and withdrawn inside one shop rather than across every shop the person can see.
   */
  private async adminScope(
    admin: AdminAuthContext,
    requested?: string,
    write = false,
  ): Promise<string> {
    if (requested !== undefined && (typeof requested !== 'string' || !requested.trim())) {
      throw new ForbiddenException('Invalid merchant scope');
    }
    const allowed = admin.memberships.map((m) => m.merchantId);
    const scoped = await this.tenancy.resolveMerchantScope(requested, allowed);
    const merchantId = scoped ?? allowed[0];
    const membership = admin.memberships.find((m) => m.merchantId === merchantId);
    if (!merchantId || !membership || (write && !['owner', 'admin'].includes(membership.role))) {
      throw new ForbiddenException('Insufficient permissions for this shop');
    }
    if (write && membership.merchantStatus === 'suspended') {
      throw new ForbiddenException('Shop is not active');
    }
    return merchantId;
  }

  @Post('payment-pages')
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(MerchantHmacGuard)
  @RequireScopes('payment_links:write')
  @ApiTags('payment-pages')
  @ApiSecurity('merchant-hmac')
  @ApiOperation({ summary: 'Create a standing payment page where payers choose the amount' })
  async create(
    @CurrentMerchant() merchant: MerchantAuthContext,
    @Body() body: CreatePaymentPageDto,
  ) {
    return this.pages.create(merchant.merchantId, body);
  }

  @Get('payment-pages')
  @UseGuards(MerchantHmacGuard)
  @RequireScopes('payment_links:read')
  @ApiTags('payment-pages')
  @ApiSecurity('merchant-hmac')
  @ApiOperation({ summary: "List this shop's payment pages" })
  async list(@CurrentMerchant() merchant: MerchantAuthContext) {
    return this.pages.list(merchant.merchantId);
  }

  @Post('payment-pages/:id/disable')
  @UseGuards(MerchantHmacGuard)
  @RequireScopes('payment_links:write')
  @ApiTags('payment-pages')
  @ApiSecurity('merchant-hmac')
  @ApiOperation({ summary: 'Stop accepting payments on a page' })
  async disable(
    @CurrentMerchant() merchant: MerchantAuthContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.pages.setActive(merchant.merchantId, id, false);
  }

  @Post('payment-pages/:id/enable')
  @UseGuards(MerchantHmacGuard)
  @RequireScopes('payment_links:write')
  @ApiTags('payment-pages')
  @ApiSecurity('merchant-hmac')
  @ApiOperation({ summary: 'Accept payments on a page again' })
  async enable(
    @CurrentMerchant() merchant: MerchantAuthContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.pages.setActive(merchant.merchantId, id, true);
  }

  @Get('admin/payment-pages')
  @UseGuards(AdminJwtGuard, RolesGuard)
  @Roles('owner', 'admin', 'support')
  @ApiTags('admin/payment-pages')
  @ApiCookieAuth('resid_access_token')
  @ApiOperation({ summary: 'The payment pages of the shops this account belongs to' })
  async listAdmin(
    @CurrentAdmin() admin: AdminAuthContext,
    @Query('merchant_id') merchantId?: string,
  ) {
    return this.pages.list(await this.adminScope(admin, merchantId));
  }

  @Post('admin/payment-pages')
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(AdminJwtGuard, RolesGuard)
  @Roles('owner', 'admin')
  @ApiTags('admin/payment-pages')
  @ApiCookieAuth('resid_access_token')
  @ApiOperation({ summary: 'Open a standing payment page for a shop' })
  async createAdmin(
    @CurrentAdmin() admin: AdminAuthContext,
    @Body() body: (CreatePaymentPageDto & { merchant_id?: string }) | undefined,
  ) {
    if (!body) throw new BadRequestException();
    return this.pages.create(await this.adminScope(admin, body.merchant_id, true), body);
  }

  @Post('admin/payment-pages/:id/disable')
  @UseGuards(AdminJwtGuard, RolesGuard)
  @Roles('owner', 'admin')
  @ApiTags('admin/payment-pages')
  @ApiCookieAuth('resid_access_token')
  @ApiOperation({ summary: 'Stop accepting payments on a page' })
  async disableAdmin(
    @CurrentAdmin() admin: AdminAuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('merchant_id') merchantId?: string,
  ) {
    return this.pages.setActive(await this.adminScope(admin, merchantId, true), id, false);
  }

  @Post('admin/payment-pages/:id/enable')
  @UseGuards(AdminJwtGuard, RolesGuard)
  @Roles('owner', 'admin')
  @ApiTags('admin/payment-pages')
  @ApiCookieAuth('resid_access_token')
  @ApiOperation({ summary: 'Accept payments on a page again' })
  async enableAdmin(
    @CurrentAdmin() admin: AdminAuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('merchant_id') merchantId?: string,
  ) {
    return this.pages.setActive(await this.adminScope(admin, merchantId, true), id, true);
  }

  @Get('public/payment-pages/:id')
  @ApiTags('public')
  @ApiOperation({ summary: 'What a payer sees before entering an amount' })
  async publicView(
    @Param('id') publicId: string,
    @ClientIp() ip: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.publicService.enforcePublicRateLimit(res, `pub-pp:${ip}`, VIEW_LIMIT_PER_MIN);
    const page = await this.pages.publicView(publicId);
    const crypto = await this.crypto.options(publicId);
    this.crypto.warmRates(crypto.map((o) => o.asset));
    return { ...page, crypto };
  }

  @Get('public/payment-pages/:id/crypto/rate')
  async cryptoRate(
    @Param('id') id: string,
    @Query() query: unknown,
    @ClientIp() ip: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    res.setHeader('Cache-Control', 'private, no-store');
    await this.publicService.enforcePublicRateLimit(res, 'crypto-rate:' + ip, 30);
    return this.crypto.previewRate(id, query);
  }

  @Post('public/payment-pages/:id/crypto/quote')
  @HttpCode(200)
  async cryptoQuote(
    @Param('id') id: string,
    @Body() body: unknown,
    @ClientIp() ip: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.publicService.enforcePublicRateLimit(res, 'crypto-quote:' + ip, 6);
    return this.crypto.quote(id, body);
  }

  @Post('public/payment-pages/:id/crypto/claim')
  @HttpCode(200)
  async cryptoClaim(
    @Param('id') id: string,
    @Body() body: unknown,
    @ClientIp() ip: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.publicService.enforcePublicRateLimit(res, 'crypto-claim:' + ip, 12);
    return this.crypto.claim(id, body);
  }

  private async ownerScope(admin: AdminAuthContext, merchant: string) {
    if (admin.role !== 'owner' || !merchant) throw new ForbiddenException();
    const id = await this.adminScope(admin, merchant, true);
    if (!admin.memberships.some((m) => m.merchantId === id && m.role === 'owner')) {
      throw new ForbiddenException();
    }
    return id;
  }

  @Post('admin/payment-pages/:id/crypto')
  @UseGuards(AdminJwtGuard, RolesGuard)
  @Roles('owner')
  async authorizePage(
    @CurrentAdmin() admin: AdminAuthContext,
    @Param('id', ParseUUIDPipe) page: string,
    @Query('merchant_id') merchant: string,
    @Body() body: unknown,
  ) {
    return this.crypto.authorizePage(
      await this.ownerScope(admin, merchant),
      admin.userId,
      page,
      body,
    );
  }

  @Post('admin/crypto-wallets')
  @UseGuards(AdminJwtGuard, RolesGuard)
  @Roles('owner')
  async saveWallet(
    @CurrentAdmin() admin: AdminAuthContext,
    @Query('merchant_id') merchant: string,
    @Body() body: unknown,
  ) {
    return this.crypto.saveWallet(await this.ownerScope(admin, merchant), admin.userId, body);
  }

  @Get('admin/crypto-sources')
  @UseGuards(AdminJwtGuard, RolesGuard)
  @Roles('owner')
  async sources(@CurrentAdmin() admin: AdminAuthContext, @Query('merchant_id') merchant: string) {
    return this.crypto.settings(await this.ownerScope(admin, merchant));
  }

  @Post('admin/crypto-sources')
  @UseGuards(AdminJwtGuard, RolesGuard)
  @Roles('owner')
  async saveSources(
    @CurrentAdmin() admin: AdminAuthContext,
    @Query('merchant_id') merchant: string,
    @Body() body: unknown,
  ) {
    return this.crypto.saveSettings(await this.ownerScope(admin, merchant), admin.userId, body);
  }

  @Get('admin/crypto-deposits')
  @UseGuards(AdminJwtGuard, RolesGuard)
  @Roles('owner', 'admin')
  async deposits(@CurrentAdmin() admin: AdminAuthContext, @Query('merchant_id') merchant: string) {
    return this.crypto.list(await this.adminScope(admin, merchant, true));
  }

  @Post('admin/crypto-deposits/review')
  @UseGuards(AdminJwtGuard, RolesGuard)
  @Roles('owner', 'admin')
  async review(
    @CurrentAdmin() admin: AdminAuthContext,
    @Query('merchant_id') merchant: string,
    @Body() body: unknown,
  ) {
    return this.crypto.review(await this.adminScope(admin, merchant, true), admin.userId, body);
  }

  @Post('public/payment-pages/:id/start')
  @HttpCode(HttpStatus.CREATED)
  @ApiTags('public')
  @ApiOperation({ summary: 'Turn an amount a payer chose into a payment of their own' })
  async start(
    @Param('id') publicId: string,
    @Body() body: StartPaymentDto | undefined,
    @ClientIp() ip: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.publicService.enforcePublicRateLimit(res, `pp-start:${ip}`, START_LIMIT_PER_MIN);
    if (!body) throw new BadRequestException();
    return this.pages.startPayment(publicId, body.amount_rial);
  }
}
