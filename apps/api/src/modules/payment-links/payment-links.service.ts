import { HttpStatus, Injectable } from '@nestjs/common';
import {
  bigIntRialToSafeNumber,
  type CreatePaymentLinkInput,
  type CreatePaymentLinkResponse,
  ERROR_CODES,
  type PaymentLinkStatus,
} from '@resid/shared';
import { generateBase62Token } from '@resid/shared/server';
import { AppConfigService } from '../../common/config/app-config.service';
import { syncUrlWithProxyPort } from '../../common/config/origin-ports';
import { AppProblemException } from '../../common/errors/problem.exception';
import { recordOutboxEventInTx } from '../../common/events/outbox-event.util';
import { patchRequestContext } from '../../common/logger/request-context';
import { TenancyService } from '../../common/tenancy/tenancy.service';
import type { MerchantAuthContext } from '../../common/types/auth.types';
import { OrderEffectsService } from '../../worker/order-effects.service';
import { OrdersService } from '../orders/orders.service';
import type { PaymentLinksQueryInput } from './payment-links.dto';
import { PUBLIC_ID } from './payment-links-public.service';
import { PaymentLinksRepository } from './payment-links.repository';

export function serializeMerchantLinkSummary(row: {
  link: {
    publicId: string;
    orderId: string;
    orderRef: string;
    customerRef: string | null;
    callbackUrl: string | null;
    baseAmountRial: bigint;
    code: number;
    totalAmountRial: bigint;
    status: PaymentLinkStatus;
    expiresAt: Date;
    viewedAt: Date | null;
    paidAt: Date | null;
    cancelledAt: Date | null;
    expiredAt: Date | null;
    inboundSource: string | null;
    metadata: Record<string, unknown>;
    createdAt: Date;
    updatedAt: Date;
  };
  merchantName: string;
  bankCode: string;
  cardMasked: string;
}) {
  return {
    id: row.link.publicId,
    order_id: row.link.orderId,
    merchant_name: row.merchantName,
    order_ref: row.link.orderRef,
    customer_ref: row.link.customerRef,
    callback_url: row.link.callbackUrl,
    base_amount_rial: bigIntRialToSafeNumber(row.link.baseAmountRial),
    code: row.link.code,
    total_amount_rial: bigIntRialToSafeNumber(row.link.totalAmountRial),
    status: row.link.status,
    bank_code: row.bankCode,
    card_number_masked: row.cardMasked,
    expires_at: row.link.expiresAt.toISOString(),
    viewed_at: row.link.viewedAt?.toISOString() ?? null,
    paid_at: row.link.paidAt?.toISOString() ?? null,
    cancelled_at: row.link.cancelledAt?.toISOString() ?? null,
    expired_at: row.link.expiredAt?.toISOString() ?? null,
    inbound_source: row.link.inboundSource,
    metadata: row.link.metadata,
    created_at: row.link.createdAt.toISOString(),
    updated_at: row.link.updatedAt.toISOString(),
  };
}

function linkNotFound(): AppProblemException {
  return new AppProblemException({
    status: HttpStatus.NOT_FOUND,
    code: ERROR_CODES.PAYMENT_LINK_NOT_FOUND,
    title: 'Payment Link Not Found',
    detail: 'Payment link does not exist',
  });
}

@Injectable()
export class PaymentLinksService {
  constructor(
    private readonly repo: PaymentLinksRepository,
    private readonly ordersService: OrdersService,
    private readonly config: AppConfigService,
    private readonly effects: OrderEffectsService,
    private readonly tenancy: TenancyService,
  ) {}

  private buildCheckoutUrl(publicId: string): string {
    const base = syncUrlWithProxyPort(
      this.config.env.CHECKOUT_BASE_URL,
      this.config.env.CADDY_HTTP_PORT,
      this.config.env.CADDY_HTTPS_PORT,
    ).replace(/\/+$/, '');
    return `${base}/p/${publicId}`;
  }

  private async persistPaymentLinkRecord(params: {
    merchantId: string;
    publicId: string;
    orderId: string;
    cardId: string;
    orderRef: string;
    callbackUrl?: string | null;
    input: CreatePaymentLinkInput;
    totalAmountRial: number;
    code: number;
    expiresAtIso: string;
  }) {
    return this.repo.runInTransaction(async (tx) => {
      const link = await this.repo.insertPaymentLinkInTx(tx, {
        publicId: params.publicId,
        merchantId: params.merchantId,
        orderId: params.orderId,
        cardId: params.cardId,
        orderRef: params.orderRef,
        customerRef: params.input.customer_ref ?? null,
        callbackUrl: params.callbackUrl ?? params.input.callback_url ?? null,
        baseAmountRial: BigInt(params.input.base_amount_rial),
        code: params.code,
        totalAmountRial: BigInt(params.totalAmountRial),
        status: 'pending',
        expiresAt: new Date(params.expiresAtIso),
        metadata: params.input.metadata ?? {},
      });
      if (!link) throw new Error('Failed to create payment link');

      const outbox = await recordOutboxEventInTx(tx, {
        merchantId: params.merchantId,
        paymentLinkId: params.publicId,
        orderId: params.orderId,
        event: 'payment_link.created',
        data: {
          payment_link_id: params.publicId,
          order_ref: params.orderRef,
          total_rial: params.totalAmountRial,
          status: 'pending',
        },
      });
      return { link, deliveryIds: outbox.deliveryIds };
    });
  }

  async createLink(
    merchant: MerchantAuthContext,
    input: CreatePaymentLinkInput,
    idempotencyKey?: string,
  ): Promise<CreatePaymentLinkResponse> {
    const publicId = generateBase62Token(24);
    const orderRef = input.order_ref?.trim() || `PL-${publicId.slice(0, 14)}`;
    const reserved = await this.ordersService.reserveOrder(
      merchant,
      {
        merchant_order_ref: orderRef,
        base_amount_rial: input.base_amount_rial,
        ...(input.card_id ? { card_id: input.card_id } : {}),
        ...(input.metadata ? { metadata: input.metadata } : {}),
      },
      idempotencyKey,
      undefined,
      input.ttl_seconds,
    );

    const existing = await this.repo.findByOrderId(reserved.order_id);
    if (existing) {
      return {
        id: existing.publicId,
        url: this.buildCheckoutUrl(existing.publicId),
        order_id: reserved.order_id,
        order_ref: existing.orderRef,
        base_amount_rial: bigIntRialToSafeNumber(existing.baseAmountRial),
        total_amount_rial: bigIntRialToSafeNumber(existing.totalAmountRial),
        code: existing.code,
        expires_at: existing.expiresAt.toISOString(),
        card_number_masked: reserved.card_number_masked,
      };
    }

    return this.createAndDispatchLink({ merchant, publicId, orderRef, reserved, input });
  }

  private async createAndDispatchLink(params: {
    merchant: MerchantAuthContext;
    publicId: string;
    orderRef: string;
    reserved: Awaited<ReturnType<OrdersService['reserveOrder']>>;
    input: CreatePaymentLinkInput;
  }): Promise<CreatePaymentLinkResponse> {
    const orderCard = await this.repo.findOrderCardRow(params.reserved.order_id);
    if (!orderCard) throw new Error('Reserved order missing from database');
    const txRes = await this.persistPaymentLinkRecord({
      merchantId: params.merchant.merchantId,
      publicId: params.publicId,
      orderId: params.reserved.order_id,
      cardId: orderCard.card.id,
      orderRef: params.orderRef,
      callbackUrl: params.input.callback_url ?? params.merchant.settings.callbackUrl ?? null,
      input: params.input,
      totalAmountRial: params.reserved.total_amount_rial,
      code: params.reserved.code,
      expiresAtIso: params.reserved.expires_at,
    });
    await this.effects.enqueueWebhookDeliveries(txRes.deliveryIds, true);
    patchRequestContext({ orderId: params.reserved.order_id });
    return {
      id: params.publicId,
      url: this.buildCheckoutUrl(params.publicId),
      order_id: params.reserved.order_id,
      order_ref: params.orderRef,
      base_amount_rial: params.input.base_amount_rial,
      total_amount_rial: params.reserved.total_amount_rial,
      code: params.reserved.code,
      expires_at: params.reserved.expires_at,
      card_number_masked: params.reserved.card_number_masked,
    };
  }

  async getMerchantLinkStatus(merchantId: string, publicId: string) {
    const row = await this.repo.findByPublicIdScoped(publicId, [merchantId]);
    if (!row) {
      throw new AppProblemException({
        status: HttpStatus.NOT_FOUND,
        code: ERROR_CODES.PAYMENT_LINK_NOT_FOUND,
        title: 'Payment Link Not Found',
        detail: 'Payment link does not exist for this merchant',
      });
    }
    return {
      id: row.link.publicId,
      status: row.link.status,
      paid_at: row.link.paidAt?.toISOString() ?? null,
      expires_at: row.link.expiresAt.toISOString(),
      total_rial: bigIntRialToSafeNumber(row.link.totalAmountRial),
      order_ref: row.link.orderRef,
      inbound_source: (row.link.inboundSource as 'sms' | 'notification' | 'manual' | null) ?? null,
    };
  }

  async listLinks(
    allowedMerchantIds: string[],
    query: PaymentLinksQueryInput,
    explicitMerchantId?: string,
  ) {
    const scopedMerchantId = await this.tenancy.resolveMerchantScope(
      explicitMerchantId ?? query.merchant_id,
      allowedMerchantIds,
    );
    const res = await this.repo.findPaginated({
      allowedMerchantIds,
      ...(scopedMerchantId ? { merchantId: scopedMerchantId } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.search ? { search: query.search } : {}),
      ...(query.from ? { from: new Date(query.from) } : {}),
      ...(query.to ? { to: new Date(query.to) } : {}),
      page: query.page,
      limit: query.limit,
      exportAll: query.export === 'csv',
    });

    return {
      items: res.items.map(serializeMerchantLinkSummary),
      total: res.total,
      page: query.page,
      limit: query.limit,
    };
  }

  /** The customer gives up on the payment page; the link's secret id is what entitles them to. */
  async cancelByCustomer(publicId: string) {
    const joined = PUBLIC_ID.test(publicId)
      ? await this.repo.findPublicJoinByPublicId(publicId)
      : null;
    if (!joined) throw linkNotFound();
    return this.cancelMerchantLink(
      {
        merchantId: joined.link.merchantId,
        apiKeyId: 'customer',
        keyId: 'customer',
        scopes: ['orders:write'],
        settings: {},
      },
      publicId,
      'customer',
    );
  }

  async cancelMerchantLink(
    merchant: MerchantAuthContext,
    publicId: string,
    cancelledBy: 'merchant' | 'customer' = 'merchant',
  ) {
    const existing = await this.repo.findByPublicIdScoped(publicId, [merchant.merchantId]);
    if (!existing) {
      throw linkNotFound();
    }

    await this.ordersService.cancelOrder(merchant, existing.link.orderId);
    const now = new Date();
    const txRes = await this.repo.runInTransaction(async (tx) => {
      await this.repo.markCancelledInTx(tx, publicId, merchant.merchantId, now);
      return recordOutboxEventInTx(tx, {
        merchantId: merchant.merchantId,
        paymentLinkId: publicId,
        orderId: existing.link.orderId,
        event: 'payment_link.cancelled',
        createdAt: now,
        data: {
          payment_link_id: publicId,
          order_ref: existing.link.orderRef,
          total_rial: bigIntRialToSafeNumber(existing.link.totalAmountRial),
          status: 'cancelled',
          cancelled_by: cancelledBy,
        },
      });
    });

    await this.effects.enqueueWebhookDeliveries(txRes.deliveryIds, true);
    await this.effects.publishPaymentLinkStatus(publicId, 'cancelled');
    return { id: publicId, status: 'cancelled' as const, cancelled_at: now.toISOString() };
  }

  async getScopedDetail(allowedMerchantIds: string[], publicId: string) {
    const row = await this.repo.findByPublicIdScoped(publicId, allowedMerchantIds);
    if (!row) {
      throw linkNotFound();
    }
    const { events, deliveries } = await this.repo.findDetailArtifacts(
      row.link.publicId,
      row.link.orderId,
      row.link.merchantId,
    );
    return {
      payment_link: serializeMerchantLinkSummary(row),
      order_status: row.orderStatus,
      simulate_payment_enabled: this.config.env.ALLOW_SIMULATE_PAYMENT,
      events: events.map((e) => ({
        id: e.id,
        event: e.event,
        payload: e.payload,
        created_at: e.createdAt.toISOString(),
      })),
      webhook_deliveries: deliveries.map((d) => ({
        id: d.id,
        event_id: d.eventId,
        endpoint_id: d.endpointId,
        target_url: d.targetUrl,
        event: d.event,
        status: d.status,
        attempts: d.attempts,
        response_code: d.responseCode,
        last_error: d.lastError,
        sent_at: d.sentAt?.toISOString() ?? null,
        created_at: d.createdAt.toISOString(),
      })),
    };
  }
}
