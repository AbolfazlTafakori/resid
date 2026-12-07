import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  ERROR_CODES,
  updateMerchantBrandSchema,
  type UpdateMerchantBrandInput,
  updateMerchantSettingsSelfSchema,
  type UpdateMerchantSettingsSelfInput,
} from '@resid/shared';
import {
  ClientIp,
  CurrentAdmin,
  CurrentMerchantScope,
} from '../../common/decorators/auth.decorators';
import { AppProblemException } from '../../common/errors/problem.exception';
import { AdminJwtGuard } from '../../common/guards/admin-jwt.guard';
import { TenancyGuard } from '../../common/guards/tenancy.guard';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import type { AdminAuthContext, AuthenticatedRequest } from '../../common/types/auth.types';
import { AppReleasesService } from '../app-releases/app-releases.service';
import { BrandsService } from '../brands/brands.service';
import { OrdersService } from '../orders/orders.service';
import { readMultipartLogoFile } from './merchant-portal.multipart';
import { buildMerchantScopedAdminContext, MerchantPortalService } from './merchant-portal.service';

@ApiTags('merchant-portal')
@ApiCookieAuth('resid_access_token')
@Controller('v1/merchant')
@UseGuards(AdminJwtGuard, TenancyGuard)
export class MerchantPortalController {
  constructor(
    private readonly portalService: MerchantPortalService,
    private readonly ordersService: OrdersService,
    private readonly brandsService: BrandsService,
    private readonly appReleases: AppReleasesService,
  ) {}

  @Get('summary')
  @ApiOperation({ summary: 'Merchant-scoped KPI & chart summary for /panel dashboard' })
  async summary(
    @CurrentAdmin() admin: AdminAuthContext,
    @CurrentMerchantScope() merchantId: string,
  ) {
    const scoped = buildMerchantScopedAdminContext(admin, merchantId);
    const [kpi, settings] = await Promise.all([
      this.ordersService.getDashboardSummary(scoped, merchantId),
      this.portalService.getSettings(merchantId),
    ]);
    return {
      ...kpi,
      plan: settings.plan,
      effective_auto_confirm_limit_rial: settings.effective_auto_confirm_limit_rial,
    };
  }

  @Get('bank-catalog')
  @ApiOperation({ summary: 'Safe public bank catalog without parser regex rules' })
  bankCatalog() {
    return this.portalService.getSafeBankCatalog();
  }

  @Get('brand')
  async getBrand(@CurrentMerchantScope() merchantId: string) {
    return this.brandsService.getBrand(merchantId);
  }

  @Patch('brand')
  async updateBrand(
    @CurrentAdmin() admin: AdminAuthContext,
    @CurrentMerchantScope() merchantId: string,
    @Body(new ZodValidationPipe(updateMerchantBrandSchema)) body: UpdateMerchantBrandInput,
    @ClientIp() ip: string,
  ) {
    return this.brandsService.updateBrand(merchantId, admin.userId, body, ip);
  }

  @Post('brand/logo')
  @HttpCode(HttpStatus.OK)
  async uploadBrandLogo(
    @CurrentAdmin() admin: AdminAuthContext,
    @CurrentMerchantScope() merchantId: string,
    @Req() req: AuthenticatedRequest,
    @ClientIp() ip: string,
  ) {
    const fileBytes = await readMultipartLogoFile(req);
    if (fileBytes.length === 0) {
      throw new AppProblemException({
        status: HttpStatus.BAD_REQUEST,
        code: ERROR_CODES.VALIDATION_ERROR,
        title: 'Empty File',
        detail: 'Uploaded logo binary is empty',
      });
    }
    return this.brandsService.saveLogo(merchantId, admin.userId, fileBytes, ip);
  }

  @Get('settings')
  async getSettings(@CurrentMerchantScope() merchantId: string) {
    return this.portalService.getSettings(merchantId);
  }

  @Patch('settings')
  async updateSettings(
    @CurrentAdmin() admin: AdminAuthContext,
    @CurrentMerchantScope() merchantId: string,
    @Body(new ZodValidationPipe(updateMerchantSettingsSelfSchema))
    body: UpdateMerchantSettingsSelfInput,
    @ClientIp() ip: string,
  ) {
    return this.portalService.updateSettings(merchantId, admin.userId, body, ip);
  }

  @Get('app-download')
  async getAppDownload() {
    const latest = await this.appReleases.getLatestPublicMetadata();
    return {
      latest,
      direct_url: '/dl/latest.apk',
    };
  }
}
