import {
  Body,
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
import {
  ApiCookieAuth,
  ApiOkResponse,
  ApiOperation,
  ApiSecurity,
  ApiTags,
} from '@nestjs/swagger';
import { ingestMessageSchema } from '@resid/shared';
import type { Response } from 'express';
import {
  ClientIp,
  CurrentAdmin,
  CurrentDevice,
  Roles,
} from '../../common/decorators/auth.decorators';
import { AdminJwtGuard } from '../../common/guards/admin-jwt.guard';
import { DeviceHmacGuard } from '../../common/guards/device-hmac.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import type { AdminAuthContext, DeviceAuthContext } from '../../common/types/auth.types';
import { toCsv } from '../../common/utils/csv.util';
import {
  InboundQueryDto,
  inboundQuerySchema,
  IngestMessageDto,
  IngestResponseDto,
} from './ingest.dto';
import { IngestService } from './ingest.service';

@Controller('v1')
export class IngestController {
  constructor(private readonly ingestService: IngestService) {}

  @Post('ingest')
  @HttpCode(HttpStatus.OK)
  @UseGuards(DeviceHmacGuard)
  @ApiTags('ingest')
  @ApiSecurity('device-hmac')
  @ApiOperation({ summary: 'Ingest raw bank SMS or notification from an authenticated device' })
  @ApiOkResponse({ type: IngestResponseDto })
  async ingest(
    @CurrentDevice() device: DeviceAuthContext,
    @Body(new ZodValidationPipe(ingestMessageSchema)) body: IngestMessageDto,
  ): Promise<IngestResponseDto> {
    return this.ingestService.ingestMessage(device, body);
  }

  @Get('admin/inbound')
  @UseGuards(AdminJwtGuard, RolesGuard)
  @Roles('owner', 'admin', 'support')
  @ApiTags('admin/inbound')
  @ApiCookieAuth('resid_access_token')
  @ApiOperation({ summary: 'List raw inbound messages and parsed JSON side by side' })
  async listAdmin(
    @CurrentAdmin() admin: AdminAuthContext,
    @Query(new ZodValidationPipe(inboundQuerySchema)) query: InboundQueryDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.ingestService.listAdminInbound(admin, query);
    if (query.export === 'csv') {
      const csv = toCsv(
        [
          'id',
          'merchant_id',
          'source',
          'sender',
          'match_status',
          'matched_order_id',
          'bank_ts',
          'received_at',
          'failure_reason',
          'body',
        ],
        result.items.map((m) => [
          m.id,
          m.merchant_id,
          m.source,
          m.sender,
          m.match_status,
          m.matched_order_id ?? '',
          m.bank_ts,
          m.received_at,
          m.failure_reason ?? '',
          m.body,
        ]),
      );
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="inbound-messages.csv"');
      return csv;
    }
    return result;
  }

  @Get('admin/inbound/:id/raw')
  @UseGuards(AdminJwtGuard, RolesGuard)
  @Roles('owner', 'admin', 'support')
  @ApiTags('admin/inbound')
  @ApiCookieAuth('resid_access_token')
  @ApiOperation({ summary: 'Retrieve full raw stored inbound payload for dispute verification (audited)' })
  async getRaw(
    @CurrentAdmin() admin: AdminAuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @ClientIp() ip: string,
  ) {
    return this.ingestService.getRawInbound(admin, id, ip);
  }

  @Get('admin/inbound/:id/fix-context')
  @UseGuards(AdminJwtGuard, RolesGuard)
  @Roles('owner', 'admin', 'support')
  @ApiTags('admin/inbound')
  @ApiCookieAuth('resid_access_token')
  @ApiOperation({ summary: 'Load bank hints, active patterns, and pending order candidates for inline fix-it UI' })
  async getFixContext(
    @CurrentAdmin() admin: AdminAuthContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.ingestService.getFixContext(admin, id);
  }

  @Post('admin/inbound/:id/replay')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AdminJwtGuard, RolesGuard)
  @Roles('owner', 'admin')
  @ApiTags('admin/inbound')
  @ApiCookieAuth('resid_access_token')
  @ApiOperation({ summary: 'Re-parse stored inbound message with latest patterns and attempt matching (audited)' })
  async replay(
    @CurrentAdmin() admin: AdminAuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @ClientIp() ip: string,
  ) {
    return this.ingestService.replayInbound(admin, id, ip);
  }
}
