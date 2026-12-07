import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { createApiKeySchema } from '@resid/shared';
import { ClientIp, CurrentAdmin, Roles } from '../../common/decorators/auth.decorators';
import { AdminJwtGuard } from '../../common/guards/admin-jwt.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import type { AdminAuthContext } from '../../common/types/auth.types';
import { CreateApiKeyDto } from './api-keys.dto';
import { ApiKeysService } from './api-keys.service';

@ApiTags('admin/api-keys')
@ApiCookieAuth('resid_access_token')
@Controller('v1/admin/merchants/:merchantId/api-keys')
@UseGuards(AdminJwtGuard, RolesGuard)
export class ApiKeysController {
  constructor(private readonly apiKeysService: ApiKeysService) {}

  @Get()
  @Roles('owner', 'admin', 'support')
  @ApiOperation({ summary: 'List merchant API keys' })
  async list(
    @CurrentAdmin() admin: AdminAuthContext,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
  ) {
    return this.apiKeysService.list(admin, merchantId);
  }

  @Post()
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Issue a new scoped API key (returns secret once)' })
  async issue(
    @CurrentAdmin() admin: AdminAuthContext,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @Body(new ZodValidationPipe(createApiKeySchema)) body: CreateApiKeyDto,
    @ClientIp() ip: string,
  ) {
    return this.apiKeysService.issue(admin, merchantId, body, ip);
  }

  @Post(':id/rotate')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Revoke existing API key and issue replacement with same scopes' })
  async rotate(
    @CurrentAdmin() admin: AdminAuthContext,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @ClientIp() ip: string,
  ) {
    return this.apiKeysService.rotate(admin, merchantId, id, ip);
  }

  @Post(':id/revoke')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Revoke an API key immediately' })
  async revoke(
    @CurrentAdmin() admin: AdminAuthContext,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @ClientIp() ip: string,
  ) {
    return this.apiKeysService.revoke(admin, merchantId, id, ip);
  }
}
