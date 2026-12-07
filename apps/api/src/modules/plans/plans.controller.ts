import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  assignMerchantPlanSchema,
  createPlanSchema,
  updatePlanSchema,
} from '@resid/shared';
import type { Response } from 'express';
import { ClientIp, CurrentAdmin, Roles } from '../../common/decorators/auth.decorators';
import { AdminJwtGuard } from '../../common/guards/admin-jwt.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import type { AdminAuthContext } from '../../common/types/auth.types';
import { toCsv } from '../../common/utils/csv.util';
import {
  AssignMerchantPlanDto,
  CreatePlanDto,
  SettlementQueryDto,
  settlementQuerySchema,
  UpdatePlanDto,
} from './plans.dto';
import { PlansService } from './plans.service';

@ApiTags('admin/plans')
@ApiCookieAuth('resid_access_token')
@Controller('v1/admin')
@UseGuards(AdminJwtGuard, RolesGuard)
export class PlansController {
  constructor(private readonly plansService: PlansService) {}

  @Get('plans')
  @Roles('owner', 'admin', 'support')
  @ApiOperation({ summary: 'List subscription/fee plans and attached merchant counts' })
  async listPlans() {
    return this.plansService.listPlans();
  }

  @Post('plans')
  @HttpCode(HttpStatus.CREATED)
  @Roles('owner')
  @ApiOperation({ summary: 'Create a new pricing/auto-confirm plan' })
  async createPlan(
    @CurrentAdmin() admin: AdminAuthContext,
    @Body(new ZodValidationPipe(createPlanSchema)) body: CreatePlanDto,
    @ClientIp() ip: string,
  ) {
    return this.plansService.createPlan(admin, body, ip);
  }

  @Patch('plans/:id')
  @Roles('owner')
  @ApiOperation({ summary: 'Update a plan fee percentage, bounds, or auto-confirm limit' })
  async updatePlan(
    @CurrentAdmin() admin: AdminAuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updatePlanSchema)) body: UpdatePlanDto,
    @ClientIp() ip: string,
  ) {
    return this.plansService.updatePlan(admin, id, body, ip);
  }

  @Patch('merchants/:merchantId/plan')
  @Roles('owner')
  @ApiOperation({ summary: 'Assign a merchant to a pricing plan' })
  async assignPlan(
    @CurrentAdmin() admin: AdminAuthContext,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @Body(new ZodValidationPipe(assignMerchantPlanSchema)) body: AssignMerchantPlanDto,
    @ClientIp() ip: string,
  ) {
    return this.plansService.assignMerchantPlan(admin, merchantId, body.plan_id, ip);
  }

  @Get('settlement')
  @Roles('owner', 'admin', 'support')
  @ApiOperation({ summary: 'Aggregate merchant paid revenue, gateway fees, and net settlement' })
  async settlement(
    @Query(new ZodValidationPipe(settlementQuerySchema)) query: SettlementQueryDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const report = await this.plansService.getSettlementReport(query);
    if (query.export === 'csv') {
      const csv = toCsv(
        [
          'merchant_id',
          'merchant_name',
          'merchant_slug',
          'plan_name',
          'fee_percent',
          'paid_count',
          'gross_rial',
          'fee_rial',
          'net_rial',
          'paid_review_count',
          'paid_review_rial',
        ],
        report.items.map((r) => [
          r.merchant_id,
          r.merchant_name,
          r.merchant_slug,
          r.plan_name,
          r.fee_percent,
          r.paid_count,
          r.gross_rial,
          r.fee_rial,
          r.net_rial,
          r.paid_review_count,
          r.paid_review_rial,
        ]),
      );
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="settlement.csv"');
      return csv;
    }
    return report;
  }
}
