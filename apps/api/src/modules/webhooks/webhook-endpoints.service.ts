import crypto from 'node:crypto';
import { HttpStatus, Injectable } from '@nestjs/common';
import {
  type CreateWebhookEndpointInput,
  ERROR_CODES,
  type UpdateWebhookEndpointInput,
} from '@resid/shared';
import { sealSecret } from '@resid/shared/server';
import { AppConfigService } from '../../common/config/app-config.service';
import { AppProblemException } from '../../common/errors/problem.exception';
import { recordOutboxEventInTx } from '../../common/events/outbox-event.util';
import { TenancyService } from '../../common/tenancy/tenancy.service';
import type { AdminAuthContext } from '../../common/types/auth.types';
import { QueueService } from '../../worker/queue.service';
import { AuditService } from '../audit/audit.service';
import type { EventsQueryInput } from './webhooks.dto';
import { WebhooksRepository } from './webhooks.repository';

function serializeEndpoint(row: {
  id: string;
  merchantId: string;
  url: string;
  events: string[];
  description: string | null;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: row.id,
    merchant_id: row.merchantId,
    url: row.url,
    events: row.events,
    description: row.description,
    active: row.active,
    has_secret: true,
    created_at: row.createdAt.toISOString(),
    updated_at: row.updatedAt.toISOString(),
  };
}

function buildEndpointUpdatePatch(
  input: UpdateWebhookEndpointInput,
  rotatedSecret: string | undefined,
  encryptionKey: string,
) {
  return {
    ...(input.url !== undefined ? { url: input.url } : {}),
    ...(input.events !== undefined ? { events: input.events } : {}),
    ...(input.description !== undefined ? { description: input.description } : {}),
    ...(input.active !== undefined ? { active: input.active } : {}),
    ...(rotatedSecret ? { secretEncrypted: sealSecret(rotatedSecret, encryptionKey) } : {}),
  };
}

@Injectable()
export class WebhookEndpointsService {
  constructor(
    private readonly repo: WebhooksRepository,
    private readonly config: AppConfigService,
    private readonly tenancy: TenancyService,
    private readonly queue: QueueService,
    private readonly audit: AuditService,
  ) {}

  async listEndpointsForMerchant(merchantId: string) {
    const items = await this.repo.listEndpoints([merchantId]);
    return { items: items.map(serializeEndpoint) };
  }

  async listEndpointsForAdmin(admin: AdminAuthContext, requestedMerchantId?: string) {
    const allowedMerchantIds = admin.memberships.map((m) => m.merchantId);
    const scopedMerchantId = await this.tenancy.resolveMerchantScope(
      requestedMerchantId,
      allowedMerchantIds,
    );
    const targetIds = scopedMerchantId ? [scopedMerchantId] : allowedMerchantIds;
    const items = await this.repo.listEndpoints(targetIds);
    return { items: items.map(serializeEndpoint) };
  }

  async createEndpoint(params: {
    merchantId: string;
    input: CreateWebhookEndpointInput;
    actorUserId?: string;
    ip?: string;
  }) {
    const rawSecret = `rwh_${crypto.randomBytes(24).toString('hex')}`;
    const created = await this.repo.createEndpoint({
      merchantId: params.merchantId,
      url: params.input.url,
      secretEncrypted: sealSecret(rawSecret, this.config.env.APP_ENCRYPTION_KEY),
      events: params.input.events,
      ...(params.input.description ? { description: params.input.description } : {}),
      active: params.input.active,
    });
    if (!created) throw new Error('Failed to create webhook endpoint');

    await this.audit.log({
      actorUserId: params.actorUserId ?? null,
      merchantId: params.merchantId,
      action: 'webhook_endpoint.create',
      entity: 'webhook_endpoint',
      entityId: created.id,
      before: null,
      after: { url: created.url, events: created.events, active: created.active },
      ip: params.ip ?? null,
    });

    return {
      ...serializeEndpoint(created),
      secret: rawSecret,
    };
  }

  async updateEndpoint(params: {
    endpointId: string;
    allowedMerchantIds: string[];
    input: UpdateWebhookEndpointInput;
    actorUserId?: string;
    ip?: string;
  }) {
    const before = await this.repo.findEndpointById(params.endpointId);
    if (!before || !params.allowedMerchantIds.includes(before.merchantId)) {
      throw new AppProblemException({
        status: HttpStatus.NOT_FOUND,
        code: ERROR_CODES.NOT_FOUND,
        title: 'Webhook Endpoint Not Found',
        detail: 'Webhook endpoint does not exist',
      });
    }

    const rotatedSecret = params.input.rotate_secret
      ? `rwh_${crypto.randomBytes(24).toString('hex')}`
      : undefined;
    const updated = await this.repo.updateEndpoint(
      before.id,
      before.merchantId,
      buildEndpointUpdatePatch(params.input, rotatedSecret, this.config.env.APP_ENCRYPTION_KEY),
    );
    if (!updated) throw new Error('Failed to update webhook endpoint');

    await this.audit.log({
      actorUserId: params.actorUserId ?? null,
      merchantId: before.merchantId,
      action: 'webhook_endpoint.update',
      entity: 'webhook_endpoint',
      entityId: before.id,
      before: { url: before.url, events: before.events, active: before.active },
      after: { url: updated.url, events: updated.events, active: updated.active, rotated: Boolean(rotatedSecret) },
      ip: params.ip ?? null,
    });

    return {
      ...serializeEndpoint(updated),
      ...(rotatedSecret ? { secret: rotatedSecret } : {}),
    };
  }

  async deleteEndpoint(params: {
    endpointId: string;
    allowedMerchantIds: string[];
    actorUserId?: string;
    ip?: string;
  }) {
    const before = await this.repo.findEndpointById(params.endpointId);
    if (!before || !params.allowedMerchantIds.includes(before.merchantId)) {
      throw new AppProblemException({
        status: HttpStatus.NOT_FOUND,
        code: ERROR_CODES.NOT_FOUND,
        title: 'Webhook Endpoint Not Found',
        detail: 'Webhook endpoint does not exist',
      });
    }
    await this.repo.deleteEndpoint(before.id, before.merchantId);
    await this.audit.log({
      actorUserId: params.actorUserId ?? null,
      merchantId: before.merchantId,
      action: 'webhook_endpoint.delete',
      entity: 'webhook_endpoint',
      entityId: before.id,
      before: { url: before.url },
      after: null,
      ip: params.ip ?? null,
    });
    return { ok: true };
  }

  async sendTestEvent(params: {
    endpointId: string;
    allowedMerchantIds: string[];
    actorUserId?: string;
    ip?: string;
  }) {
    const endpoint = await this.repo.findEndpointById(params.endpointId);
    if (!endpoint || !params.allowedMerchantIds.includes(endpoint.merchantId)) {
      throw new AppProblemException({
        status: HttpStatus.NOT_FOUND,
        code: ERROR_CODES.NOT_FOUND,
        title: 'Webhook Endpoint Not Found',
        detail: 'Webhook endpoint does not exist',
      });
    }

    const outbox = await this.repo.runInTransaction<{ eventId: string; deliveryIds: string[] }>((tx) =>
      recordOutboxEventInTx(tx, {
        merchantId: endpoint.merchantId,
        paymentLinkId: null,
        orderId: null,
        event: 'webhook.test',
        forceEndpointId: endpoint.id,
        data: {
          payment_link_id: 'pl_test_sample_00000000',
          order_ref: 'TEST-WEBHOOK-1001',
          total_rial: 10045,
          status: 'paid',
          paid_at: new Date().toISOString(),
          inbound_source: 'sms',
        },
      }),
    );

    for (const delId of outbox.deliveryIds) {
      await this.queue.enqueueWebhookDelivery(delId, 0, true);
    }

    await this.audit.log({
      actorUserId: params.actorUserId ?? null,
      merchantId: endpoint.merchantId,
      action: 'webhook_endpoint.test',
      entity: 'webhook_endpoint',
      entityId: endpoint.id,
      before: null,
      after: { event_id: outbox.eventId, delivery_ids: outbox.deliveryIds },
      ip: params.ip ?? null,
    });

    return { ok: true, event_id: outbox.eventId, delivery_ids: outbox.deliveryIds };
  }

  async listEvents(allowedMerchantIds: string[], query: EventsQueryInput, explicitMerchantId?: string) {
    const scopedMerchantId = await this.tenancy.resolveMerchantScope(
      explicitMerchantId ?? query.merchant_id,
      allowedMerchantIds,
    );
    const result = await this.repo.listEvents({
      allowedMerchantIds,
      ...(scopedMerchantId ? { merchantId: scopedMerchantId } : {}),
      ...(query.payment_link_id ? { paymentLinkId: query.payment_link_id } : {}),
      ...(query.order_id ? { orderId: query.order_id } : {}),
      ...(query.event ? { event: query.event } : {}),
      page: query.page,
      limit: query.limit,
    });
    return {
      items: result.items.map((e) => ({
        id: e.id,
        merchant_id: e.merchantId,
        payment_link_id: e.paymentLinkId,
        order_id: e.orderId,
        event: e.event,
        payload: e.payload,
        created_at: e.createdAt.toISOString(),
      })),
      total: result.total,
      page: query.page,
      limit: query.limit,
    };
  }

  async replayEvent(params: {
    eventId: string;
    allowedMerchantIds: string[];
    actorUserId?: string;
    ip?: string;
  }) {
    const eventRow = await this.repo.findEventById(params.eventId);
    if (!eventRow || !params.allowedMerchantIds.includes(eventRow.merchantId)) {
      throw new AppProblemException({
        status: HttpStatus.NOT_FOUND,
        code: ERROR_CODES.NOT_FOUND,
        title: 'Event Not Found',
        detail: 'Event record does not exist',
      });
    }

    const deliveryIds = await this.repo.prepareEventReplayDeliveries(eventRow);
    for (const delId of deliveryIds) {
      await this.queue.enqueueWebhookDelivery(delId, 0, true);
    }

    await this.audit.log({
      actorUserId: params.actorUserId ?? null,
      merchantId: eventRow.merchantId,
      action: 'event.replay',
      entity: 'event',
      entityId: eventRow.id,
      before: null,
      after: { replayed_deliveries: deliveryIds.length },
      ip: params.ip ?? null,
    });

    return { ok: true, event_id: eventRow.id, delivery_ids: deliveryIds };
  }
}
