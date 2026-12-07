import { Controller, Get, Header, Query, Res, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { CurrentAdmin, Roles } from '../../common/decorators/auth.decorators';
import { AdminJwtGuard } from '../../common/guards/admin-jwt.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import type { AdminAuthContext } from '../../common/types/auth.types';
import { toCsv } from '../../common/utils/csv.util';
import { AuditQueryDto, auditQuerySchema } from './audit.dto';
import { AuditService } from './audit.service';

@ApiTags('admin/audit')
@ApiCookieAuth('resid_access_token')
@Controller('v1/admin/audit')
@UseGuards(AdminJwtGuard, RolesGuard)
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  @Get()
  @Roles('owner', 'admin', 'support')
  @ApiOperation({ summary: 'List immutable audit log entries (supports CSV export)' })
  @Header('Cache-Control', 'no-store')
  async list(
    @CurrentAdmin() admin: AdminAuthContext,
    @Query(new ZodValidationPipe(auditQuerySchema)) query: AuditQueryDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.auditService.list(admin, query);
    if (query.export === 'csv') {
      const csv = toCsv(
        ['id', 'created_at', 'actor_user_id', 'merchant_id', 'action', 'entity', 'entity_id', 'ip', 'user_agent'],
        result.items.map((item) => [
          item.id,
          item.createdAt.toISOString(),
          item.actorUserId ?? '',
          item.merchantId ?? '',
          item.action,
          item.entity,
          item.entityId,
          item.ip ?? '',
          item.userAgent ?? '',
        ]),
      );
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="audit-log.csv"');
      return csv;
    }
    return result;
  }
}
