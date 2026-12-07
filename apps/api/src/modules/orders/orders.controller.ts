import {
  Body,
  Controller,
  Get,
  Headers,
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
  ApiHeader,
  ApiOkResponse,
  ApiOperation,
  ApiSecurity,
  ApiTags,
} from '@nestjs/swagger';
import { createOrderSchema } from '@resid/shared';
import type { Response } from 'express';
import {
  ClientIp,
  CurrentAdmin,
  CurrentMerchant,
  RequireScopes,
  Roles,
} from '../../common/decorators/auth.decorators';
import { AdminJwtGuard } from '../../common/guards/admin-jwt.guard';
import { MerchantHmacGuard } from '../../common/guards/merchant-hmac.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import type { AdminAuthContext, MerchantAuthContext } from '../../common/types/auth.types';
import { toCsv } from '../../common/utils/csv.util';
import {
  CreateOrderDto,
  CreateOrderResponseDto,
  OrdersQueryDto,
  ordersQuerySchema,
  type OrdersSummaryQueryInput,
  ordersSummaryQuerySchema,
} from './orders.dto';
import { OrdersService } from './orders.service';

@Controller('v1')
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Post('orders')
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(MerchantHmacGuard)
  @RequireScopes('orders:write')
  @ApiTags('orders')
  @ApiSecurity('merchant-hmac')
  @ApiHeader({ name: 'X-Idempotency-Key', required: false })
  @ApiOperation({ summary: 'Reserve a unique Rial payment amount for an order' })
  @ApiOkResponse({ type: CreateOrderResponseDto })
  async reserve(
    @CurrentMerchant() merchant: MerchantAuthContext,
    @Body(new ZodValidationPipe(createOrderSchema)) body: CreateOrderDto,
    @Headers('x-idempotency-key') idempotencyKey?: string,
  ): Promise<CreateOrderResponseDto> {
    return this.ordersService.reserveOrder(merchant, body, idempotencyKey);
  }

  @Get('orders/:id')
  @UseGuards(MerchantHmacGuard)
  @RequireScopes('orders:read')
  @ApiTags('orders')
  @ApiSecurity('merchant-hmac')
  @ApiOperation({ summary: 'Get order detail and timeline for merchant' })
  async getOne(
    @CurrentMerchant() merchant: MerchantAuthContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.ordersService.getOrderDetail([merchant.merchantId], id);
  }

  @Post('orders/:id/cancel')
  @HttpCode(HttpStatus.OK)
  @UseGuards(MerchantHmacGuard)
  @RequireScopes('orders:write')
  @ApiTags('orders')
  @ApiSecurity('merchant-hmac')
  @ApiOperation({ summary: 'Cancel a pending order' })
  async cancel(
    @CurrentMerchant() merchant: MerchantAuthContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.ordersService.cancelOrder(merchant, id);
  }

  @Get('admin/orders')
  @UseGuards(AdminJwtGuard, RolesGuard)
  @Roles('owner', 'admin', 'support')
  @ApiTags('admin/orders')
  @ApiCookieAuth('resid_access_token')
  @ApiOperation({ summary: 'List paginated orders with server-side filters and CSV export' })
  async listAdmin(
    @CurrentAdmin() admin: AdminAuthContext,
    @Query(new ZodValidationPipe(ordersQuerySchema)) query: OrdersQueryDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.ordersService.listAdminOrders(admin, query);
    if (query.export === 'csv') {
      const csv = toCsv(
        [
          'id',
          'merchant_id',
          'merchant_order_ref',
          'base_amount_rial',
          'code',
          'total_amount_rial',
          'status',
          'card_number_masked',
          'reserved_at',
          'expires_at',
          'paid_at',
        ],
        result.items.map((o) => [
          o.id,
          o.merchant_id,
          o.merchant_order_ref,
          o.base_amount_rial,
          o.code,
          o.total_amount_rial,
          o.status,
          o.card_number_masked ?? '',
          o.reserved_at,
          o.expires_at,
          o.paid_at ?? '',
        ]),
      );
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="orders.csv"');
      return csv;
    }
    return result;
  }

  @Get('admin/orders/summary')
  @UseGuards(AdminJwtGuard, RolesGuard)
  @Roles('owner', 'admin', 'support')
  @ApiTags('admin/orders')
  @ApiCookieAuth('resid_access_token')
  @ApiOperation({ summary: 'Get aggregated dashboard KPIs in Rial' })
  async summary(
    @CurrentAdmin() admin: AdminAuthContext,
    @Query(new ZodValidationPipe(ordersSummaryQuerySchema)) query: OrdersSummaryQueryInput,
  ) {
    return this.ordersService.getDashboardSummary(admin, query.merchant_id);
  }

  @Get('admin/orders/:id')
  @UseGuards(AdminJwtGuard, RolesGuard)
  @Roles('owner', 'admin', 'support')
  @ApiTags('admin/orders')
  @ApiCookieAuth('resid_access_token')
  @ApiOperation({ summary: 'Get full order detail, timeline, and matched inbound message' })
  async getAdminDetail(
    @CurrentAdmin() admin: AdminAuthContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.ordersService.getAdminOrderDetail(admin, id);
  }

  @Post('admin/orders/:id/cancel')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AdminJwtGuard, RolesGuard)
  @Roles('owner', 'admin')
  @ApiTags('admin/orders')
  @ApiCookieAuth('resid_access_token')
  @ApiOperation({ summary: 'Cancel a pending order from the admin panel' })
  async cancelAdmin(
    @CurrentAdmin() admin: AdminAuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @ClientIp() ip: string,
  ) {
    return this.ordersService.cancelAdminOrder(admin, id, ip);
  }

  @Post('admin/orders/:id/confirm-review')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AdminJwtGuard, RolesGuard)
  @Roles('owner', 'admin')
  @ApiTags('admin/orders')
  @ApiCookieAuth('resid_access_token')
  @ApiOperation({ summary: 'Approve a paid_review order above auto-confirm threshold' })
  async confirmReviewAdmin(
    @CurrentAdmin() admin: AdminAuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @ClientIp() ip: string,
  ) {
    return this.ordersService.confirmPaidReviewOrder(
      admin.memberships.map((m) => m.merchantId),
      id,
      admin.userId,
      ip,
    );
  }
}
