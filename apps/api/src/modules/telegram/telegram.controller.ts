import {
  Body,
  Controller,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { ApiExcludeEndpoint, ApiOperation, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { timingSafeEqual } from 'node:crypto';
import { AppConfigService } from '../../common/config/app-config.service';
import { CurrentMerchant, RequireScopes } from '../../common/decorators/auth.decorators';
import { MerchantHmacGuard } from '../../common/guards/merchant-hmac.guard';
import type { MerchantAuthContext } from '../../common/types/auth.types';
import { TelegramService } from './telegram.service';

@Controller('v1/telegram')
export class TelegramController {
  constructor(
    private readonly telegram: TelegramService,
    private readonly config: AppConfigService,
  ) {}

  /**
   * Where Telegram delivers everything the bot sees. Open to the internet, so the shared secret is
   * what separates a real update from anyone who finds the address -- compared in constant time,
   * since a comparison that returns early tells an attacker how much of the secret they have right.
   *
   * It always answers 200 once the secret checks out. Telegram retries anything else, and a retry
   * of an update that already did its work is how a customer gets told twice.
   */
  @Post('links/:id')
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(MerchantHmacGuard)
  @RequireScopes('orders:write')
  @ApiTags('telegram')
  @ApiSecurity('merchant-hmac')
  @ApiOperation({ summary: 'A Telegram address where this payment can be made' })
  async linkForPayment(
    @CurrentMerchant() merchant: MerchantAuthContext,
    @Param('id') linkPublicId: string,
  ) {
    return this.telegram.linkForPayment(merchant.merchantId, linkPublicId);
  }

  @Post('webhook')
  @HttpCode(HttpStatus.OK)
  @ApiExcludeEndpoint()
  async webhook(
    @Headers('x-telegram-bot-api-secret-token') provided: string | undefined,
    @Body() update: unknown,
  ): Promise<{ ok: true }> {
    const expected = this.config.env.TELEGRAM_WEBHOOK_SECRET;
    if (!expected || !provided || !this.sameSecret(provided, expected)) {
      throw new UnauthorizedException();
    }
    await this.telegram.handleUpdate(update as Parameters<TelegramService['handleUpdate']>[0]);
    return { ok: true };
  }

  private sameSecret(a: string, b: string): boolean {
    const left = Buffer.from(a);
    const right = Buffer.from(b);
    if (left.length !== right.length) return false;
    return timingSafeEqual(left, right);
  }
}
