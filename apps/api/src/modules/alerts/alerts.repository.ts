import { Injectable } from '@nestjs/common';
import {
  alerts,
  auditLog,
  devices,
  inboundMessages,
  merchants,
  orders,
  webhookDeliveries,
} from '@resid/db';
import type { AlertRule, AlertSeverity } from '@resid/shared';
import { and, count, desc, eq, gte, inArray, isNull, lt, or, sql, type SQL } from 'drizzle-orm';
import { DrizzleService } from '../../common/db/drizzle.service';

@Injectable()
export class AlertsRepository {
  constructor(private readonly drizzle: DrizzleService) {}

  async hasRecentAlert(dedupeKey: string, since: Date): Promise<boolean> {
    const rows = await this.drizzle.db
      .select({ id: alerts.id })
      .from(alerts)
      .where(and(eq(alerts.dedupeKey, dedupeKey), gte(alerts.createdAt, since)))
      .limit(1);
    return rows.length > 0;
  }

  async insertAlert(params: {
    merchantId: string | null;
    rule: AlertRule;
    severity: AlertSeverity;
    entityId: string | null;
    dedupeKey: string;
    title: string;
    message: string;
    metadata: Record<string, unknown>;
  }) {
    const inserted = await this.drizzle.db
      .insert(alerts)
      .values({
        merchantId: params.merchantId,
        rule: params.rule,
        severity: params.severity,
        entityId: params.entityId,
        dedupeKey: params.dedupeKey,
        title: params.title,
        message: params.message,
        metadata: params.metadata,
      })
      .returning();
    return inserted[0] ?? null;
  }

  private buildScope(allowedMerchantIds: string[]): SQL {
    if (allowedMerchantIds.length > 0) {
      return or(isNull(alerts.merchantId), inArray(alerts.merchantId, allowedMerchantIds)) ?? isNull(alerts.merchantId);
    }
    return isNull(alerts.merchantId);
  }

  async listPaginated(params: {
    allowedMerchantIds: string[];
    merchantId?: string;
    unreadOnly?: boolean;
    page: number;
    limit: number;
  }) {
    const scopeCondition: SQL = params.merchantId
      ? eq(alerts.merchantId, params.merchantId)
      : this.buildScope(params.allowedMerchantIds);

    const conditions: SQL[] = [scopeCondition];
    if (params.unreadOnly) {
      conditions.push(isNull(alerts.readAt));
    }
    const whereClause = and(...conditions);

    const [totalRows, unreadRows, items] = await Promise.all([
      this.drizzle.db.select({ total: count() }).from(alerts).where(whereClause),
      this.drizzle.db
        .select({ total: count() })
        .from(alerts)
        .where(and(scopeCondition, isNull(alerts.readAt))),
      this.drizzle.db
        .select()
        .from(alerts)
        .where(whereClause)
        .orderBy(desc(alerts.createdAt))
        .limit(params.limit)
        .offset((params.page - 1) * params.limit),
    ]);

    return {
      items,
      total: totalRows[0]?.total ?? 0,
      unreadCount: unreadRows[0]?.total ?? 0,
    };
  }

  async markRead(id: string, allowedMerchantIds: string[]) {
    const scopeCondition = this.buildScope(allowedMerchantIds);

    const updated = await this.drizzle.db
      .update(alerts)
      .set({ readAt: new Date(), updatedAt: new Date() })
      .where(and(eq(alerts.id, id), scopeCondition))
      .returning();
    return updated[0] ?? null;
  }

  async markAllRead(allowedMerchantIds: string[]) {
    const scopeCondition = this.buildScope(allowedMerchantIds);

    await this.drizzle.db
      .update(alerts)
      .set({ readAt: new Date(), updatedAt: new Date() })
      .where(and(scopeCondition, isNull(alerts.readAt)));
  }

  async findOfflineDevices(cutoff: Date) {
    return this.drizzle.db
      .select({
        id: devices.id,
        merchantId: devices.merchantId,
        label: devices.label,
        lastHeartbeatAt: devices.lastHeartbeatAt,
      })
      .from(devices)
      .innerJoin(merchants, eq(devices.merchantId, merchants.id))
      .where(
        and(
          eq(devices.status, 'active'),
          eq(merchants.status, 'active'),
          isNull(merchants.deletedAt),
          or(
            lt(devices.lastHeartbeatAt, cutoff),
            and(isNull(devices.lastHeartbeatAt), lt(devices.createdAt, cutoff)),
          ),
        ),
      );
  }

  async findWaitingUnmatchedByMerchant(cutoff: Date) {
    return this.drizzle.db
      .select({
        merchantId: inboundMessages.merchantId,
        merchantName: merchants.name,
        waitingCount: count(),
      })
      .from(inboundMessages)
      .innerJoin(merchants, eq(inboundMessages.merchantId, merchants.id))
      .where(
        and(
          eq(inboundMessages.matchStatus, 'unmatched'),
          lt(inboundMessages.receivedAt, cutoff),
          eq(merchants.status, 'active'),
          isNull(merchants.deletedAt),
        ),
      )
      .groupBy(inboundMessages.merchantId, merchants.name);
  }

  async findActiveMerchants() {
    return this.drizzle.db
      .select({ id: merchants.id, name: merchants.name })
      .from(merchants)
      .where(and(eq(merchants.status, 'active'), isNull(merchants.deletedAt)));
  }

  async getRecentWebhookStatusesForMerchant(merchantId: string, limit = 3) {
    return this.drizzle.db
      .select({ id: webhookDeliveries.id, status: webhookDeliveries.status })
      .from(webhookDeliveries)
      .where(eq(webhookDeliveries.merchantId, merchantId))
      .orderBy(desc(webhookDeliveries.createdAt))
      .limit(limit);
  }

  async getLastHourInboundStats(since: Date) {
    return this.drizzle.db
      .select({
        merchantId: inboundMessages.merchantId,
        merchantName: merchants.name,
        totalCount: count(),
        matchedCount: sql<number>`count(*) filter (where ${inboundMessages.matchStatus} = 'matched')::int`,
      })
      .from(inboundMessages)
      .innerJoin(merchants, eq(inboundMessages.merchantId, merchants.id))
      .where(
        and(
          gte(inboundMessages.receivedAt, since),
          eq(merchants.status, 'active'),
          isNull(merchants.deletedAt),
        ),
      )
      .groupBy(inboundMessages.merchantId, merchants.name);
  }

  async getDailyMetrics(from: Date, to: Date) {
    const [paidRows, unmatchedOpenedRows, unmatchedResolvedRows, offlineAlerts] = await Promise.all([
      this.drizzle.db
        .select({
          paidCount: count(),
          paidTotalRial: sql<string>`COALESCE(SUM(${orders.totalAmountRial}), 0)::text`,
        })
        .from(orders)
        .where(and(eq(orders.status, 'paid'), gte(orders.paidAt, from), lt(orders.paidAt, to))),
      this.drizzle.db
        .select({ total: count() })
        .from(inboundMessages)
        .where(
          and(
            eq(inboundMessages.matchStatus, 'unmatched'),
            gte(inboundMessages.receivedAt, from),
            lt(inboundMessages.receivedAt, to),
          ),
        ),
      this.drizzle.db
        .select({ total: count() })
        .from(auditLog)
        .where(
          and(
            inArray(auditLog.action, ['unmatched.confirm', 'unmatched.ignore']),
            gte(auditLog.createdAt, from),
            lt(auditLog.createdAt, to),
          ),
        ),
      this.drizzle.db
        .select({
          deviceId: alerts.entityId,
          episodes: count(),
        })
        .from(alerts)
        .where(
          and(
            eq(alerts.rule, 'device_offline'),
            gte(alerts.createdAt, from),
            lt(alerts.createdAt, to),
          ),
        )
        .groupBy(alerts.entityId),
    ]);

    return {
      paidCount: paidRows[0]?.paidCount ?? 0,
      paidTotalRial: BigInt(paidRows[0]?.paidTotalRial ?? '0'),
      unmatchedOpened: unmatchedOpenedRows[0]?.total ?? 0,
      unmatchedResolved: unmatchedResolvedRows[0]?.total ?? 0,
      offlineByDevice: offlineAlerts.map((r) => ({
        deviceId: r.deviceId ?? 'unknown',
        episodes: r.episodes,
      })),
    };
  }
}
