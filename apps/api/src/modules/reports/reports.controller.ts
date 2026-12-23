import {
  Body,
  Controller,
  Delete,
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
import { ApiBearerAuth, ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import {
  ClientIp,
  CurrentAdmin,
  CurrentMerchantScope,
  Roles,
} from '../../common/decorators/auth.decorators';
import { AdminJwtGuard } from '../../common/guards/admin-jwt.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { TenancyGuard } from '../../common/guards/tenancy.guard';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import type { AdminAuthContext } from '../../common/types/auth.types';
import { toCsv } from '../../common/utils/csv.util';
import { buildMerchantScopedAdminContext } from '../merchant-portal/merchant-portal.service';
import { ReportViewerGuard } from './report-viewer.guard';
import { ReportViewersService } from './report-viewers.service';
import {
  type AppSalesQuery,
  appSalesQuerySchema,
  type ConnectReportViewerInput,
  connectReportViewerSchema,
  type CreateReportViewerInput,
  createReportViewerSchema,
  type SalesQuery,
  salesQuerySchema,
} from './reports.dto';
import { SalesReportService } from './sales-report.service';

@ApiTags('admin/reports')
@ApiCookieAuth('resid_access_token')
@Controller('v1/admin')
@UseGuards(AdminJwtGuard, RolesGuard)
export class AdminReportsController {
  constructor(
    private readonly sales: SalesReportService,
    private readonly viewers: ReportViewersService,
  ) {}

  @Get('sales')
  @Roles('owner', 'admin', 'support')
  @ApiOperation({ summary: 'Compare the sales of every accessible shop (supports CSV export)' })
  async compare(
    @CurrentAdmin() admin: AdminAuthContext,
    @Query(new ZodValidationPipe(salesQuerySchema)) query: SalesQuery,
    @Res({ passthrough: true }) res: Response,
  ) {
    const report = await this.sales.compareShops(admin, query);
    if (query.export !== 'csv') return report;
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="sales.csv"');
    return toCsv(
      ['shop', 'paid_count', 'gross_rial', 'average_rial', 'fee_rial', 'reversed_count', 'reversed_rial', 'last_paid_at'],
      report.shops.map((shop) => [
        shop.merchant_name,
        shop.paid_count,
        shop.gross_rial,
        shop.average_rial,
        shop.fee_rial,
        shop.reversed_count,
        shop.reversed_rial,
        shop.last_paid_at ?? '',
      ]),
    );
  }

  @Get('merchants/:merchantId/report-viewers')
  @Roles('owner', 'admin', 'support')
  listViewers(
    @CurrentAdmin() admin: AdminAuthContext,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
  ) {
    return this.viewers.list(admin, merchantId);
  }

  @Post('merchants/:merchantId/report-viewers')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: "Create a one-time code that lets a phone read this shop's sales" })
  createViewer(
    @CurrentAdmin() admin: AdminAuthContext,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @Body(new ZodValidationPipe(createReportViewerSchema)) body: CreateReportViewerInput,
    @ClientIp() ip: string,
  ) {
    return this.viewers.create(admin, merchantId, body.label, ip);
  }

  @Delete('merchants/:merchantId/report-viewers/:id')
  @Roles('owner', 'admin')
  revokeViewer(
    @CurrentAdmin() admin: AdminAuthContext,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @ClientIp() ip: string,
  ) {
    return this.viewers.revoke(admin, merchantId, id, ip);
  }
}

@ApiTags('merchant-portal')
@ApiCookieAuth('resid_access_token')
@Controller('v1/merchant')
@UseGuards(AdminJwtGuard, TenancyGuard)
export class PortalReportsController {
  constructor(
    private readonly sales: SalesReportService,
    private readonly viewers: ReportViewersService,
  ) {}

  @Get('sales')
  @ApiOperation({ summary: "The signed-in shop's own sales" })
  ownSales(
    @CurrentMerchantScope() merchantId: string,
    @Query(new ZodValidationPipe(salesQuerySchema)) query: SalesQuery,
  ) {
    return this.sales.forShop(merchantId, query);
  }

  @Get('report-viewers')
  listViewers(
    @CurrentAdmin() admin: AdminAuthContext,
    @CurrentMerchantScope() merchantId: string,
  ) {
    return this.viewers.list(buildMerchantScopedAdminContext(admin, merchantId), merchantId);
  }

  @Post('report-viewers')
  createViewer(
    @CurrentAdmin() admin: AdminAuthContext,
    @CurrentMerchantScope() merchantId: string,
    @Body(new ZodValidationPipe(createReportViewerSchema)) body: CreateReportViewerInput,
    @ClientIp() ip: string,
  ) {
    const scoped = buildMerchantScopedAdminContext(admin, merchantId);
    return this.viewers.create(scoped, merchantId, body.label, ip);
  }

  @Delete('report-viewers/:id')
  revokeViewer(
    @CurrentAdmin() admin: AdminAuthContext,
    @CurrentMerchantScope() merchantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @ClientIp() ip: string,
  ) {
    const scoped = buildMerchantScopedAdminContext(admin, merchantId);
    return this.viewers.revoke(scoped, merchantId, id, ip);
  }
}

@ApiTags('app')
@Controller('v1/app/reports')
export class AppReportsController {
  constructor(
    private readonly sales: SalesReportService,
    private readonly viewers: ReportViewersService,
  ) {}

  @Post('connect')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Exchange a one-time code for read-only access to one shop' })
  connect(
    @Body(new ZodValidationPipe(connectReportViewerSchema)) body: ConnectReportViewerInput,
    @ClientIp() ip: string,
  ) {
    return this.viewers.connect(body.code, ip);
  }

  @Get('sales')
  @UseGuards(ReportViewerGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Sales of the shop the token belongs to' })
  shopSales(
    @CurrentMerchantScope() merchantId: string,
    @Query(new ZodValidationPipe(appSalesQuerySchema)) query: AppSalesQuery,
  ) {
    return this.sales.forShop(merchantId, query);
  }
}
