import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { createMerchantSchema, merchantSettingsSchema, updateMerchantSchema } from '@resid/shared';
import type { Response } from 'express';
import { ClientIp, CurrentAdmin, Roles } from '../../common/decorators/auth.decorators';
import { AdminJwtGuard } from '../../common/guards/admin-jwt.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import type { AdminAuthContext } from '../../common/types/auth.types';
import { toCsv } from '../../common/utils/csv.util';
import {
  CreateMerchantDto,
  MerchantsQueryDto,
  merchantsQuerySchema,
  UpdateMerchantDto,
  UpdateMerchantSettingsDto,
} from './merchants.dto';
import { MerchantsService } from './merchants.service';

@ApiTags('admin/merchants')
@ApiCookieAuth('resid_access_token')
@Controller('v1/admin/merchants')
@UseGuards(AdminJwtGuard, RolesGuard)
export class MerchantsController {
  constructor(private readonly merchantsService: MerchantsService) {}

  @Get()
  @Roles('owner', 'admin', 'support')
  @ApiOperation({ summary: 'List merchants accessible to the admin user (supports CSV export)' })
  async list(
    @CurrentAdmin() admin: AdminAuthContext,
    @Query(new ZodValidationPipe(merchantsQuerySchema)) query: MerchantsQueryDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.merchantsService.list(admin, query);
    if (query.export === 'csv') {
      const csv = toCsv(
        ['id', 'name', 'slug', 'status', 'webhook_url', 'created_at'],
        result.items.map((m) => [
          m.id,
          m.name,
          m.slug,
          m.status,
          m.webhook_url ?? '',
          m.created_at,
        ]),
      );
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="merchants.csv"');
      return csv;
    }
    return result;
  }

  @Post()
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Create a new merchant and assign creator as owner' })
  async create(
    @CurrentAdmin() admin: AdminAuthContext,
    @Body(new ZodValidationPipe(createMerchantSchema)) body: CreateMerchantDto,
    @ClientIp() ip: string,
  ) {
    return this.merchantsService.create(admin, body, ip);
  }

  @Get(':merchantId')
  @Roles('owner', 'admin', 'support')
  @ApiOperation({ summary: 'Get merchant details' })
  async getOne(
    @CurrentAdmin() admin: AdminAuthContext,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
  ) {
    return this.merchantsService.getOne(admin, merchantId);
  }

  @Patch(':merchantId')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Update merchant profile, webhook config, or settings' })
  async update(
    @CurrentAdmin() admin: AdminAuthContext,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @Body(new ZodValidationPipe(updateMerchantSchema)) body: UpdateMerchantDto,
    @ClientIp() ip: string,
  ) {
    return this.merchantsService.update(admin, merchantId, body, ip);
  }

  @Post(':merchantId/suspend')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Suspend merchant' })
  async suspend(
    @CurrentAdmin() admin: AdminAuthContext,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @ClientIp() ip: string,
  ) {
    return this.merchantsService.setStatus(admin, merchantId, 'suspended', ip);
  }

  @Post(':merchantId/activate')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Activate merchant' })
  async activate(
    @CurrentAdmin() admin: AdminAuthContext,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @ClientIp() ip: string,
  ) {
    return this.merchantsService.setStatus(admin, merchantId, 'active', ip);
  }

  @Delete(':merchantId')
  @Roles('owner')
  @ApiOperation({ summary: 'Soft-delete a merchant and suspend its operations' })
  async remove(
    @CurrentAdmin() admin: AdminAuthContext,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @ClientIp() ip: string,
  ) {
    return this.merchantsService.remove(admin, merchantId, ip);
  }

  @Get(':merchantId/settings')
  @Roles('owner', 'admin', 'support')
  @ApiOperation({ summary: 'Get merchant settings' })
  async getSettings(
    @CurrentAdmin() admin: AdminAuthContext,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
  ) {
    const merchant = await this.merchantsService.getOne(admin, merchantId);
    return merchant.settings;
  }

  @Patch(':merchantId/settings')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Update merchant settings' })
  async updateSettings(
    @CurrentAdmin() admin: AdminAuthContext,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @Body(new ZodValidationPipe(merchantSettingsSchema)) body: UpdateMerchantSettingsDto,
    @ClientIp() ip: string,
  ) {
    return this.merchantsService.update(admin, merchantId, { settings: body }, ip);
  }
}
