import { HttpStatus, Injectable } from '@nestjs/common';
import { ERROR_CODES } from '@resid/shared';
import { AppProblemException } from '../../common/errors/problem.exception';
import { TenancyService } from '../../common/tenancy/tenancy.service';
import type { AdminAuthContext } from '../../common/types/auth.types';
import { QueueService } from '../../worker/queue.service';
import { AuditService } from '../audit/audit.service';
import type { WebhooksQueryInput } from './webhooks.dto';
import { WebhooksRepository } from './webhooks.repository';

function serializeDelivery(row: {
  id: string;
  merchantId: string;
  orderId: string | null;
  eventId?: string | null;
  endpointId?: string | null;
  targetUrl?: string | null;
  event: string;
  payload: Record<string, unknown>;
  status: 'pending' | 'sent' | 'failed';
  attempts: number;
  lastError: string | null;
  nextRetryAt: Date | null;
  sentAt: Date | null;
  responseCode: number | null;
  createdAt: Date;
}) {
  return {
    id: row.id,
    merchant_id: row.merchantId,
    order_id: row.orderId,
    event_id: row.eventId ?? null,
    endpoint_id: row.endpointId ?? null,
    target_url: row.targetUrl ?? null,
    event: row.event,
    payload: row.payload,
    status: row.status,
    attempts: row.attempts,
    last_error: row.lastError,
    next_retry_at: row.nextRetryAt?.toISOString() ?? null,
    sent_at: row.sentAt?.toISOString() ?? null,
    response_code: row.responseCode,
    created_at: row.createdAt.toISOString(),
  };
}

@Injectable()
export class WebhooksService {
  constructor(
    private readonly repo: WebhooksRepository,
    private readonly tenancy: TenancyService,
    private readonly queue: QueueService,
    private readonly audit: AuditService,
  ) {}

  async list(admin: AdminAuthContext, query: WebhooksQueryInput, explicitMerchantId?: string) {
    const allowedMerchantIds = admin.memberships.map((m) => m.merchantId);
    const scopedMerchantId = await this.tenancy.resolveMerchantScope(
      explicitMerchantId ?? query.merchant_id,
      allowedMerchantIds,
    );

    const result = await this.repo.findPaginated({
      allowedMerchantIds,
      merchantId: scopedMerchantId,
      status: query.status,
      event: query.event,
      eventId: query.event_id,
      paymentLinkId: query.payment_link_id,
      page: query.page,
      limit: query.limit,
      exportAll: query.export === 'csv',
    });

    return {
      items: result.items.map(serializeDelivery),
      total: result.total,
      page: query.page,
      limit: query.limit,
    };
  }

  async replay(admin: AdminAuthContext, deliveryId: string, ip: string) {
    const before = await this.repo.findById(deliveryId);
    if (!before) {
      throw new AppProblemException({
        status: HttpStatus.NOT_FOUND,
        code: ERROR_CODES.NOT_FOUND,
        title: 'Webhook Delivery Not Found',
        detail: 'Webhook delivery record does not exist',
      });
    }

    await this.tenancy.resolveMerchantScope(
      before.merchantId,
      admin.memberships.map((m) => m.merchantId),
    );

    const updated = await this.repo.resetForReplay(deliveryId);
    if (before.eventId) {
      await this.queue.enqueueWebhookDelivery(deliveryId, 0, true);
    } else {
      await this.queue.enqueueWebhookDelivery(deliveryId);
    }

    await this.audit.log({
      actorUserId: admin.userId,
      merchantId: before.merchantId,
      action: 'webhook.replay',
      entity: 'webhook_delivery',
      entityId: deliveryId,
      before: { status: before.status, attempts: before.attempts },
      after: { status: 'pending' },
      ip,
    });

    return updated ? serializeDelivery(updated) : serializeDelivery(before);
  }
}
