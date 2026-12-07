import { Injectable } from '@nestjs/common';
import {
  events,
  paymentLinks,
  type ResidDatabase,
  webhookDeliveries,
  webhookEndpoints,
} from '@resid/db';
import { and, count, desc, eq, inArray, type SQL } from 'drizzle-orm';
import { DrizzleService } from '../../common/db/drizzle.service';
import { combineConditions, executePaginatedQuery } from '../../common/db/pagination.util';

export type WebhooksTx = Parameters<Parameters<ResidDatabase['transaction']>[0]>[0];

@Injectable()
export class WebhooksRepository {
  constructor(private readonly drizzle: DrizzleService) {}

  async findPaginated(params: {
    allowedMerchantIds: string[];
    merchantId?: string;
    status?: 'pending' | 'sent' | 'failed';
    event?: string;
    eventId?: string;
    paymentLinkId?: string;
    page: number;
    limit: number;
    exportAll?: boolean;
  }) {
    const conditions: SQL[] = [];
    if (params.merchantId) {
      conditions.push(eq(webhookDeliveries.merchantId, params.merchantId));
    } else if (params.allowedMerchantIds.length > 0) {
      conditions.push(inArray(webhookDeliveries.merchantId, params.allowedMerchantIds));
    } else {
      return { items: [], total: 0 };
    }
    if (params.status) conditions.push(eq(webhookDeliveries.status, params.status));
    if (params.event) conditions.push(eq(webhookDeliveries.event, params.event));
    if (params.eventId) conditions.push(eq(webhookDeliveries.eventId, params.eventId));
    if (params.paymentLinkId) {
      const linkRows = await this.drizzle.db
        .select({ orderId: paymentLinks.orderId })
        .from(paymentLinks)
        .where(eq(paymentLinks.publicId, params.paymentLinkId))
        .limit(1);
      if (linkRows[0]) {
        conditions.push(eq(webhookDeliveries.orderId, linkRows[0].orderId));
      } else {
        return { items: [], total: 0 };
      }
    }

    const whereClause = combineConditions(conditions);
    return executePaginatedQuery({
      page: params.page,
      limit: params.limit,
      ...(params.exportAll !== undefined ? { exportAll: params.exportAll } : {}),
      runTotal: () =>
        this.drizzle.db.select({ count: count() }).from(webhookDeliveries).where(whereClause),
      runRows: (offset, limit) =>
        this.drizzle.db
          .select()
          .from(webhookDeliveries)
          .where(whereClause)
          .orderBy(desc(webhookDeliveries.createdAt))
          .limit(limit)
          .offset(offset),
    });
  }

  async findById(id: string) {
    const rows = await this.drizzle.db
      .select()
      .from(webhookDeliveries)
      .where(eq(webhookDeliveries.id, id))
      .limit(1);
    return rows[0] ?? null;
  }

  async resetForReplay(id: string) {
    const updated = await this.drizzle.db
      .update(webhookDeliveries)
      .set({
        status: 'pending',
        nextRetryAt: null,
        lastError: null,
        sentAt: null,
        updatedAt: new Date(),
      })
      .where(eq(webhookDeliveries.id, id))
      .returning();
    return updated[0] ?? null;
  }

  async listEndpoints(merchantIds: string[]) {
    if (merchantIds.length === 0) return [];
    return this.drizzle.db
      .select()
      .from(webhookEndpoints)
      .where(inArray(webhookEndpoints.merchantId, merchantIds))
      .orderBy(desc(webhookEndpoints.createdAt));
  }

  async findEndpointById(id: string) {
    const rows = await this.drizzle.db
      .select()
      .from(webhookEndpoints)
      .where(eq(webhookEndpoints.id, id))
      .limit(1);
    return rows[0] ?? null;
  }

  async createEndpoint(params: {
    merchantId: string;
    url: string;
    secretEncrypted: string;
    events: string[];
    description?: string;
    active: boolean;
  }) {
    const inserted = await this.drizzle.db.insert(webhookEndpoints).values(params).returning();
    return inserted[0] ?? null;
  }

  async updateEndpoint(
    id: string,
    merchantId: string,
    patch: Partial<{
      url: string;
      secretEncrypted: string;
      events: string[];
      description: string | null;
      active: boolean;
    }>,
  ) {
    const updated = await this.drizzle.db
      .update(webhookEndpoints)
      .set({ ...patch, updatedAt: new Date() })
      .where(and(eq(webhookEndpoints.id, id), eq(webhookEndpoints.merchantId, merchantId)))
      .returning();
    return updated[0] ?? null;
  }

  async deleteEndpoint(id: string, merchantId: string) {
    const deleted = await this.drizzle.db
      .delete(webhookEndpoints)
      .where(and(eq(webhookEndpoints.id, id), eq(webhookEndpoints.merchantId, merchantId)))
      .returning();
    return deleted[0] ?? null;
  }

  async listEvents(params: {
    allowedMerchantIds: string[];
    merchantId?: string;
    paymentLinkId?: string;
    orderId?: string;
    event?: string;
    page: number;
    limit: number;
  }) {
    const conditions: SQL[] = [];
    if (params.merchantId) {
      conditions.push(eq(events.merchantId, params.merchantId));
    } else if (params.allowedMerchantIds.length > 0) {
      conditions.push(inArray(events.merchantId, params.allowedMerchantIds));
    } else {
      return { items: [], total: 0 };
    }
    if (params.paymentLinkId) conditions.push(eq(events.paymentLinkId, params.paymentLinkId));
    if (params.orderId) conditions.push(eq(events.orderId, params.orderId));
    if (params.event) conditions.push(eq(events.event, params.event));

    const whereClause = combineConditions(conditions);
    return executePaginatedQuery({
      page: params.page,
      limit: params.limit,
      runTotal: () => this.drizzle.db.select({ count: count() }).from(events).where(whereClause),
      runRows: (offset, limit) =>
        this.drizzle.db
          .select()
          .from(events)
          .where(whereClause)
          .orderBy(desc(events.createdAt))
          .limit(limit)
          .offset(offset),
    });
  }

  async findEventById(id: string) {
    const rows = await this.drizzle.db.select().from(events).where(eq(events.id, id)).limit(1);
    return rows[0] ?? null;
  }

  async prepareEventReplayDeliveries(eventRow: typeof events.$inferSelect): Promise<string[]> {
    return this.drizzle.db.transaction(async (tx) => {
      const existingDeliveries = await tx
        .select()
        .from(webhookDeliveries)
        .where(eq(webhookDeliveries.eventId, eventRow.id));

      const deliveryIds: string[] = [];
      for (const del of existingDeliveries) {
        await tx
          .update(webhookDeliveries)
          .set({ status: 'pending', nextRetryAt: null, lastError: null, sentAt: null, updatedAt: new Date() })
          .where(eq(webhookDeliveries.id, del.id));
        deliveryIds.push(del.id);
      }

      if (deliveryIds.length === 0) {
        const activeEndpoints = await tx
          .select()
          .from(webhookEndpoints)
          .where(and(eq(webhookEndpoints.merchantId, eventRow.merchantId), eq(webhookEndpoints.active, true)));
        for (const ep of activeEndpoints) {
          if (ep.events.length > 0 && !ep.events.includes(eventRow.event)) continue;
          const inserted = await tx
            .insert(webhookDeliveries)
            .values({
              merchantId: eventRow.merchantId,
              orderId: eventRow.orderId,
              eventId: eventRow.id,
              endpointId: ep.id,
              targetUrl: ep.url,
              event: eventRow.event,
              status: 'pending',
              payload: eventRow.payload,
            })
            .onConflictDoNothing()
            .returning({ id: webhookDeliveries.id });
          if (inserted[0]) deliveryIds.push(inserted[0].id);
        }
      }
      return deliveryIds;
    });
  }

  async runInTransaction<T>(fn: (tx: WebhooksTx) => Promise<T>): Promise<T> {
    return this.drizzle.db.transaction(fn);
  }
}
