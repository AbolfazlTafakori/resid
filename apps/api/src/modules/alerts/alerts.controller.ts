import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { paginationQuerySchema } from '@resid/shared';
import { z } from 'zod';
import { CurrentAdmin, Roles } from '../../common/decorators/auth.decorators';
import { AdminJwtGuard } from '../../common/guards/admin-jwt.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import type { AdminAuthContext } from '../../common/types/auth.types';
import { AlertsService } from './alerts.service';

const alertsQuerySchema = paginationQuerySchema.extend({
  merchant_id: z.uuid().optional(),
  unread_only: z
    .string()
    .optional()
    .transform((v) => v === 'true' || v === '1'),
});
type AlertsQueryInput = z.infer<typeof alertsQuerySchema>;

@ApiTags('admin/alerts')
@ApiCookieAuth('resid_access_token')
@Controller('v1/admin/alerts')
@UseGuards(AdminJwtGuard, RolesGuard)
export class AlertsController {
  constructor(private readonly alertsService: AlertsService) {}

  @Get()
  @Roles('owner', 'admin', 'support')
  @ApiOperation({ summary: 'List operational alerts and unread notification badge count' })
  async list(
    @CurrentAdmin() admin: AdminAuthContext,
    @Query(new ZodValidationPipe(alertsQuerySchema)) query: AlertsQueryInput,
  ) {
    return this.alertsService.list(admin, query);
  }

  @Post(':id/read')
  @HttpCode(HttpStatus.OK)
  @Roles('owner', 'admin', 'support')
  @ApiOperation({ summary: 'Mark a single alert notification as read' })
  async markRead(
    @CurrentAdmin() admin: AdminAuthContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.alertsService.markRead(admin, id);
  }

  @Post('read-all')
  @HttpCode(HttpStatus.OK)
  @Roles('owner', 'admin', 'support')
  @ApiOperation({ summary: 'Mark all accessible alerts as read' })
  async markAllRead(@CurrentAdmin() admin: AdminAuthContext) {
    return this.alertsService.markAllRead(admin);
  }
}
