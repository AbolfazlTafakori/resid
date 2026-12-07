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
import {
  type ConfirmUnmatchedInput,
  confirmUnmatchedSchema,
  type CreateSenderProposalInput,
  createSenderProposalSchema,
  type IgnoreUnmatchedInput,
  ignoreUnmatchedSchema,
} from '@resid/shared';
import type { Response } from 'express';
import {
  ClientIp,
  CurrentAdmin,
  CurrentMerchantScope,
} from '../../common/decorators/auth.decorators';
import { AdminJwtGuard } from '../../common/guards/admin-jwt.guard';
import { TenancyGuard } from '../../common/guards/tenancy.guard';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import type { AdminAuthContext } from '../../common/types/auth.types';
import { toCsv } from '../../common/utils/csv.util';
import { IngestService } from '../ingest/ingest.service';
import { OrdersService } from '../orders/orders.service';
import { SenderProposalsService } from '../sender-proposals/sender-proposals.service';
import { UnmatchedService } from '../unmatched/unmatched.service';
import {
  type PortalInboundQuery,
  portalInboundQuerySchema,
  type PortalOrdersQuery,
  portalOrdersQuerySchema,
  type PortalUnmatchedQuery,
  portalUnmatchedQuerySchema,
} from './merchant-portal.dto';
import { buildMerchantScopedAdminContext } from './merchant-portal.service';
import { MerchantPortalReplayService } from './merchant-portal-replay.service';

@ApiTags('merchant-portal')
@ApiCookieAuth('resid_access_token')
@Controller('v1/merchant')
@UseGuards(AdminJwtGuard, TenancyGuard)
export class MerchantPortalOpsController {
  constructor(
    private readonly ordersService: OrdersService,
    private readonly ingestService: IngestService,
    private readonly unmatchedService: UnmatchedService,
    private readonly senderProposals: SenderProposalsService,
    private readonly replayService: MerchantPortalReplayService,
  ) {}

  @Get('orders')
  async listOrders(
    @CurrentAdmin() admin: AdminAuthContext,
    @CurrentMerchantScope() merchantId: string,
    @Query(new ZodValidationPipe(portalOrdersQuerySchema)) query: PortalOrdersQuery,
    @Res({ passthrough: true }) res: Response,
  ) {
    const scoped = buildMerchantScopedAdminContext(admin, merchantId);
    const result = await this.ordersService.listAdminOrders(scoped, {
      ...query,
      merchant_id: merchantId,
    });
    if (query.export === 'csv') {
      const csv = toCsv(
        [
          'id', 'merchant_order_ref', 'base_amount_rial', 'code', 'total_amount_rial',
          'fee_rial', 'net_rial', 'status', 'card_number_masked', 'reserved_at', 'expires_at', 'paid_at',
        ],
        result.items.map((o) => [
          o.id, o.merchant_order_ref, o.base_amount_rial, o.code, o.total_amount_rial,
          o.fee_rial, o.net_rial, o.status, o.card_number_masked ?? '', o.reserved_at, o.expires_at, o.paid_at ?? '',
        ]),
      );
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="merchant-orders.csv"');
      return csv;
    }
    return result;
  }

  @Get('orders/:id')
  async getOrder(
    @CurrentMerchantScope() merchantId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.ordersService.getOrderDetail([merchantId], id);
  }

  @Post('orders/:id/cancel')
  @HttpCode(HttpStatus.OK)
  async cancelOrder(
    @CurrentAdmin() admin: AdminAuthContext,
    @CurrentMerchantScope() merchantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @ClientIp() ip: string,
  ) {
    return this.ordersService.cancelAdminOrder(buildMerchantScopedAdminContext(admin, merchantId), id, ip);
  }

  @Post('orders/:id/confirm-review')
  @HttpCode(HttpStatus.OK)
  async confirmReviewOrder(
    @CurrentAdmin() admin: AdminAuthContext,
    @CurrentMerchantScope() merchantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @ClientIp() ip: string,
  ) {
    return this.ordersService.confirmPaidReviewOrder([merchantId], id, admin.userId, ip);
  }

  @Post('orders/:id/escalate-review')
  @HttpCode(HttpStatus.OK)
  async escalateReviewOrder(
    @CurrentAdmin() admin: AdminAuthContext,
    @CurrentMerchantScope() merchantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @ClientIp() ip: string,
  ) {
    return this.ordersService.escalatePaidReviewOrder([merchantId], id, admin.userId, ip);
  }

  @Post('orders/:id/replay-webhook')
  @HttpCode(HttpStatus.OK)
  async replayOrderWebhook(
    @CurrentAdmin() admin: AdminAuthContext,
    @CurrentMerchantScope() merchantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @ClientIp() ip: string,
  ) {
    return this.replayService.replayOrderWebhook(admin, merchantId, id, ip);
  }

  @Get('inbound')
  async listInbound(
    @CurrentAdmin() admin: AdminAuthContext,
    @CurrentMerchantScope() merchantId: string,
    @Query(new ZodValidationPipe(portalInboundQuerySchema)) query: PortalInboundQuery,
  ) {
    return this.ingestService.listAdminInbound(
      buildMerchantScopedAdminContext(admin, merchantId),
      { ...query, merchant_id: merchantId },
    );
  }

  @Get('inbound/:id/raw')
  async getInboundRaw(
    @CurrentAdmin() admin: AdminAuthContext,
    @CurrentMerchantScope() merchantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @ClientIp() ip: string,
  ) {
    return this.ingestService.getRawInbound(buildMerchantScopedAdminContext(admin, merchantId), id, ip);
  }

  @Post('inbound/:id/replay')
  @HttpCode(HttpStatus.OK)
  async replayInbound(
    @CurrentAdmin() admin: AdminAuthContext,
    @CurrentMerchantScope() merchantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @ClientIp() ip: string,
  ) {
    return this.ingestService.replayInbound(buildMerchantScopedAdminContext(admin, merchantId), id, ip);
  }

  @Post('inbound/propose-sender')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Submit a bank SMS sender-whitelist proposal to owner review queue' })
  async proposeSender(
    @CurrentAdmin() admin: AdminAuthContext,
    @CurrentMerchantScope() merchantId: string,
    @Body(new ZodValidationPipe(createSenderProposalSchema)) body: CreateSenderProposalInput,
    @ClientIp() ip: string,
  ) {
    return this.senderProposals.createProposal(merchantId, admin.userId, body, ip);
  }

  @Get('sender-proposals')
  async listOwnProposals(@CurrentMerchantScope() merchantId: string) {
    return this.senderProposals.listProposals({ merchantId });
  }

  @Get('unmatched')
  async listUnmatchedAndReview(
    @CurrentAdmin() admin: AdminAuthContext,
    @CurrentMerchantScope() merchantId: string,
    @Query(new ZodValidationPipe(portalUnmatchedQuerySchema)) query: PortalUnmatchedQuery,
  ) {
    const scoped = buildMerchantScopedAdminContext(admin, merchantId);
    const [unmatched, reviewOrders] = await Promise.all([
      this.unmatchedService.list(scoped, { ...query, merchant_id: merchantId }),
      this.ordersService.listAdminOrders(scoped, {
        page: 1,
        limit: 50,
        merchant_id: merchantId,
        status: 'paid_review',
      }),
    ]);
    return { ...unmatched, paid_review_orders: reviewOrders.items };
  }

  @Post('unmatched/:id/confirm')
  @HttpCode(HttpStatus.OK)
  async confirmUnmatched(
    @CurrentAdmin() admin: AdminAuthContext,
    @CurrentMerchantScope() merchantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(confirmUnmatchedSchema)) body: ConfirmUnmatchedInput,
    @ClientIp() ip: string,
  ) {
    return this.unmatchedService.confirmToOrder(
      buildMerchantScopedAdminContext(admin, merchantId),
      id,
      body.order_id,
      ip,
    );
  }

  @Post('unmatched/:id/ignore')
  @HttpCode(HttpStatus.OK)
  async ignoreUnmatched(
    @CurrentAdmin() admin: AdminAuthContext,
    @CurrentMerchantScope() merchantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(ignoreUnmatchedSchema)) body: IgnoreUnmatchedInput,
    @ClientIp() ip: string,
  ) {
    return this.unmatchedService.ignore(
      buildMerchantScopedAdminContext(admin, merchantId),
      id,
      body.reason,
      ip,
    );
  }
}
