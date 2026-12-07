import {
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
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { ClientIp, CurrentAdmin, Roles } from '../../common/decorators/auth.decorators';
import { AdminJwtGuard } from '../../common/guards/admin-jwt.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import type { AdminAuthContext } from '../../common/types/auth.types';
import { toCsv } from '../../common/utils/csv.util';
import { WebhooksQueryDto, webhooksQuerySchema } from './webhooks.dto';
import { WebhooksService } from './webhooks.service';

@ApiTags('admin/webhooks')
@ApiCookieAuth('resid_access_token')
@Controller('v1/admin')
@UseGuards(AdminJwtGuard, RolesGuard)
export class WebhooksController {
  constructor(private readonly webhooksService: WebhooksService) {}

  @Get('webhooks')
  @Roles('owner', 'admin', 'support')
  @ApiOperation({ summary: 'List webhook deliveries across accessible merchants' })
  async listAll(
    @CurrentAdmin() admin: AdminAuthContext,
    @Query(new ZodValidationPipe(webhooksQuerySchema)) query: WebhooksQueryDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.webhooksService.list(admin, query);
    if (query.export === 'csv') {
      return this.sendCsv(res, result.items);
    }
    return result;
  }

  @Get('merchants/:merchantId/webhooks')
  @Roles('owner', 'admin', 'support')
  @ApiOperation({ summary: 'List webhook deliveries for a specific merchant' })
  async listForMerchant(
    @CurrentAdmin() admin: AdminAuthContext,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @Query(new ZodValidationPipe(webhooksQuerySchema)) query: WebhooksQueryDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.webhooksService.list(admin, query, merchantId);
    if (query.export === 'csv') {
      return this.sendCsv(res, result.items);
    }
    return result;
  }

  @Post('webhooks/:id/replay')
  @HttpCode(HttpStatus.OK)
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Replay an outbound webhook delivery via BullMQ' })
  async replay(
    @CurrentAdmin() admin: AdminAuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @ClientIp() ip: string,
  ) {
    return this.webhooksService.replay(admin, id, ip);
  }

  private sendCsv(
    res: Response,
    items: Array<{
      id: string;
      merchant_id: string;
      order_id: string | null;
      event: string;
      status: string;
      attempts: number;
      response_code: number | null;
      sent_at: string | null;
      last_error: string | null;
      created_at: string;
    }>,
  ): string {
    const csv = toCsv(
      [
        'id',
        'merchant_id',
        'order_id',
        'event',
        'status',
        'attempts',
        'response_code',
        'sent_at',
        'last_error',
        'created_at',
      ],
      items.map((w) => [
        w.id,
        w.merchant_id,
        w.order_id,
        w.event,
        w.status,
        w.attempts,
        w.response_code ?? '',
        w.sent_at ?? '',
        w.last_error ?? '',
        w.created_at,
      ]),
    );
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="webhooks.csv"');
    return csv;
  }
}
