import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiSecurity, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import {
  ClientIp,
  CurrentMerchant,
  RequireScopes,
} from '../../common/decorators/auth.decorators';
import { MerchantHmacGuard } from '../../common/guards/merchant-hmac.guard';
import type { MerchantAuthContext } from '../../common/types/auth.types';
import { PaymentLinksPublicService } from '../payment-links/payment-links-public.service';
import { CreatePaymentPageDto, StartPaymentDto } from './payment-pages.dto';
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
  ) {}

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
    return this.pages.create(merchant, body);
  }

  @Get('payment-pages')
  @UseGuards(MerchantHmacGuard)
  @RequireScopes('payment_links:read')
  @ApiTags('payment-pages')
  @ApiSecurity('merchant-hmac')
  @ApiOperation({ summary: 'List this shop\'s payment pages' })
  async list(@CurrentMerchant() merchant: MerchantAuthContext) {
    return this.pages.list(merchant);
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
    return this.pages.setActive(merchant, id, false);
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
    return this.pages.setActive(merchant, id, true);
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
    return this.pages.publicView(publicId);
  }

  @Post('public/payment-pages/:id/start')
  @HttpCode(HttpStatus.CREATED)
  @ApiTags('public')
  @ApiOperation({ summary: 'Turn an amount a payer chose into a payment of their own' })
  async start(
    @Param('id') publicId: string,
    @Body() body: StartPaymentDto,
    @ClientIp() ip: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.publicService.enforcePublicRateLimit(res, `pp-start:${ip}`, START_LIMIT_PER_MIN);
    return this.pages.startPayment(publicId, body.amount_rial);
  }
}
