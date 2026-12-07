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
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { confirmUnmatchedSchema, ignoreUnmatchedSchema } from '@resid/shared';
import type { Response } from 'express';
import { ClientIp, CurrentAdmin, Roles } from '../../common/decorators/auth.decorators';
import { AdminJwtGuard } from '../../common/guards/admin-jwt.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import type { AdminAuthContext } from '../../common/types/auth.types';
import { toCsv } from '../../common/utils/csv.util';
import {
  ConfirmUnmatchedDto,
  IgnoreUnmatchedDto,
  UnmatchedQueryDto,
  unmatchedQuerySchema,
} from './unmatched.dto';
import { UnmatchedService } from './unmatched.service';

@ApiTags('admin/unmatched')
@ApiCookieAuth('resid_access_token')
@Controller('v1/admin/unmatched')
@UseGuards(AdminJwtGuard, RolesGuard)
export class UnmatchedController {
  constructor(private readonly unmatchedService: UnmatchedService) {}

  @Get()
  @Roles('owner', 'admin', 'support')
  @ApiOperation({ summary: 'List unmatched/invalid inbound messages queue (CSV export supported)' })
  async list(
    @CurrentAdmin() admin: AdminAuthContext,
    @Query(new ZodValidationPipe(unmatchedQuerySchema)) query: UnmatchedQueryDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.unmatchedService.list(admin, query);
    if (query.export === 'csv') {
      const csv = toCsv(
        ['id', 'merchant_id', 'source', 'sender', 'match_status', 'failure_reason', 'bank_ts', 'body'],
        result.items.map((u) => [
          u.id,
          u.merchant_id,
          u.source,
          u.sender,
          u.match_status,
          u.failure_reason ?? '',
          u.bank_ts,
          u.body,
        ]),
      );
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="unmatched.csv"');
      return csv;
    }
    return result;
  }

  @Post(':id/confirm')
  @HttpCode(HttpStatus.OK)
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Manually confirm an unmatched inbound message against an order' })
  async confirm(
    @CurrentAdmin() admin: AdminAuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(confirmUnmatchedSchema)) body: ConfirmUnmatchedDto,
    @ClientIp() ip: string,
  ) {
    return this.unmatchedService.confirmToOrder(admin, id, body.order_id, ip);
  }

  @Post(':id/ignore')
  @HttpCode(HttpStatus.OK)
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Mark an unmatched inbound message as ignored with optional reason' })
  async ignore(
    @CurrentAdmin() admin: AdminAuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(ignoreUnmatchedSchema)) body: IgnoreUnmatchedDto,
    @ClientIp() ip: string,
  ) {
    return this.unmatchedService.ignore(admin, id, body.reason, ip);
  }
}
