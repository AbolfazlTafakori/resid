import { devices, inboundMessages, orders, paymentLinks, webhookDeliveries } from '@resid/db';
import { bigIntRialToSafeNumber } from '@resid/shared';
import { and, count, desc, eq, gte, inArray, isNotNull, sql } from 'drizzle-orm';
import type { DrizzleService } from '../../common/db/drizzle.service';

type DrizzleDb = DrizzleService['db'];

export interface OrderTimelineEntry {
  type: string;
  at: string;
  detail: Record<string, unknown>;
}

export function createEmptyOrderSummary() {
  return {
    todayPaidTotalRial: 0,
    todayPaidCount: 0,
    paidTotalRial: 0,
    paidCount: 0,
    matchRatePct: 0,
    pendingCount: 0,
    unmatchedCount: 0,
    failedWebhooksCount: 0,
    onlineDevicesCount: 0,
    totalDevicesCount: 0,
    paymentLinksCreated: 0,
    paymentLinksViewed: 0,
    paymentLinksPaid: 0,
    revenueSeries30d: [] as Array<{ date_iso: string; paid_total_rial: number; paid_count: number }>,
    unmatchedSeries14d: [] as Array<{ date_iso: string; unmatched_count: number }>,
    recentActivity: [] as Array<{
      kind: 'paid' | 'unmatched';
      id: string;
      title: string;
      amount_rial: number | null;
      at: string;
    }>,
  };
}

function buildDailySeries<T>(
  days: number,
  buildPoint: (dateIso: string, tehranDayKey: string) => T,
): T[] {
  const formatter = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tehran' });
  const series: T[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86_400_000);
    series.push(buildPoint(d.toISOString(), formatter.format(d)));
  }
  return series;
}

async function fetchPaymentLinkCounts(db: DrizzleDb, scopeIds: string[]) {
  return Promise.all([
    db.select({ totalCount: count() }).from(paymentLinks).where(inArray(paymentLinks.merchantId, scopeIds)),
    db
      .select({ totalCount: count() })
      .from(paymentLinks)
      .where(and(inArray(paymentLinks.merchantId, scopeIds), isNotNull(paymentLinks.viewedAt))),
    db
      .select({ totalCount: count() })
      .from(paymentLinks)
      .where(and(inArray(paymentLinks.merchantId, scopeIds), eq(paymentLinks.status, 'paid'))),
  ]);
}

async function fetchRawSummaryQueries(db: DrizzleDb, scopeIds: string[]) {
  return Promise.all([
    db
      .select({
        totalCount: count(),
        totalSum: sql<string>`COALESCE(SUM(${orders.totalAmountRial}), 0)::text`,
      })
      .from(orders)
      .where(and(inArray(orders.merchantId, scopeIds), eq(orders.status, 'paid'))),
    db
      .select({
        totalCount: count(),
        totalSum: sql<string>`COALESCE(SUM(${orders.totalAmountRial}), 0)::text`,
      })
      .from(orders)
      .where(
        and(
          inArray(orders.merchantId, scopeIds),
          eq(orders.status, 'paid'),
          sql`(${orders.paidAt} AT TIME ZONE 'Asia/Tehran')::date = (now() AT TIME ZONE 'Asia/Tehran')::date`,
        ),
      ),
    db
      .select({ totalCount: count() })
      .from(orders)
      .where(
        and(
          inArray(orders.merchantId, scopeIds),
          inArray(orders.status, ['paid', 'paid_review', 'expired', 'cooling']),
        ),
      ),
    db
      .select({ totalCount: count() })
      .from(orders)
      .where(and(inArray(orders.merchantId, scopeIds), eq(orders.status, 'pending'))),
    db
      .select({ totalCount: count() })
      .from(inboundMessages)
      .where(
        and(
          inArray(inboundMessages.merchantId, scopeIds),
          inArray(inboundMessages.matchStatus, ['unmatched', 'invalid']),
        ),
      ),
    db
      .select({ totalCount: count() })
      .from(webhookDeliveries)
      .where(and(inArray(webhookDeliveries.merchantId, scopeIds), eq(webhookDeliveries.status, 'failed'))),
    db
      .select({ status: devices.status, lastHeartbeatAt: devices.lastHeartbeatAt })
      .from(devices)
      .where(inArray(devices.merchantId, scopeIds)),
  ]);
}

async function fetchSummarySeriesAndActivity(db: DrizzleDb, scopeIds: string[]) {
  const thirtyDaysAgo = new Date(Date.now() - 30 * 86_400_000);
  const fourteenDaysAgo = new Date(Date.now() - 14 * 86_400_000);

  return Promise.all([
    db
      .select({
        day: sql<string>`to_char((${orders.paidAt} AT TIME ZONE 'Asia/Tehran')::date, 'YYYY-MM-DD')`,
        totalSum: sql<string>`COALESCE(SUM(${orders.totalAmountRial}), 0)::text`,
        totalCount: count(),
      })
      .from(orders)
      .where(and(inArray(orders.merchantId, scopeIds), eq(orders.status, 'paid'), gte(orders.paidAt, thirtyDaysAgo)))
      .groupBy(sql`(${orders.paidAt} AT TIME ZONE 'Asia/Tehran')::date`),
    db
      .select({
        day: sql<string>`to_char((${inboundMessages.receivedAt} AT TIME ZONE 'Asia/Tehran')::date, 'YYYY-MM-DD')`,
        totalCount: count(),
      })
      .from(inboundMessages)
      .where(
        and(
          inArray(inboundMessages.merchantId, scopeIds),
          inArray(inboundMessages.matchStatus, ['unmatched', 'invalid']),
          gte(inboundMessages.receivedAt, fourteenDaysAgo),
        ),
      )
      .groupBy(sql`(${inboundMessages.receivedAt} AT TIME ZONE 'Asia/Tehran')::date`),
    db
      .select({ id: orders.id, ref: orders.merchantOrderRef, totalAmountRial: orders.totalAmountRial, paidAt: orders.paidAt })
      .from(orders)
      .where(and(inArray(orders.merchantId, scopeIds), eq(orders.status, 'paid')))
      .orderBy(desc(orders.paidAt))
      .limit(8),
    db
      .select({
        id: inboundMessages.id,
        sender: inboundMessages.sender,
        parsed: inboundMessages.parsed,
        receivedAt: inboundMessages.receivedAt,
      })
      .from(inboundMessages)
      .where(
        and(
          inArray(inboundMessages.merchantId, scopeIds),
          inArray(inboundMessages.matchStatus, ['unmatched', 'invalid']),
        ),
      )
      .orderBy(desc(inboundMessages.receivedAt))
      .limit(8),
  ]);
}

function buildRecentActivityFeed(
  recentPaidOrders: Array<{ id: string; ref: string; totalAmountRial: bigint; paidAt: Date | null }>,
  recentUnmatchedMsgs: Array<{ id: string; sender: string; parsed: { amountRial?: number } | null; receivedAt: Date }>,
) {
  return [
    ...recentPaidOrders.map((o) => ({
      kind: 'paid' as const,
      id: o.id,
      title: o.ref,
      amount_rial: Number(o.totalAmountRial),
      at: (o.paidAt ?? new Date()).toISOString(),
    })),
    ...recentUnmatchedMsgs.map((m) => ({
      kind: 'unmatched' as const,
      id: m.id,
      title: m.sender,
      amount_rial: m.parsed?.amountRial ?? null,
      at: m.receivedAt.toISOString(),
    })),
  ]
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 10);
}

function readCount(rows: Array<{ totalCount: number }>): number {
  return rows[0]?.totalCount ?? 0;
}

function readBigSum(rows: Array<{ totalSum: string }>): number {
  return Number(BigInt(rows[0]?.totalSum ?? '0'));
}

function formatSummaryOverviewCounts(
  counts: Awaited<ReturnType<typeof fetchRawSummaryQueries>>,
  linkCounts: Awaited<ReturnType<typeof fetchPaymentLinkCounts>>,
  activeCutoff: Date,
) {
  const [
    paidRows,
    todayPaidRows,
    resolvedRows,
    pendingRows,
    unmatchedRows,
    webhookFailRows,
    deviceRows,
  ] = counts;
  const [linksCreatedRows, linksViewedRows, linksPaidRows] = linkCounts;
  const paidCount = readCount(paidRows);
  const resolvedTotal = readCount(resolvedRows);

  return {
    todayPaidTotalRial: readBigSum(todayPaidRows),
    todayPaidCount: readCount(todayPaidRows),
    paidTotalRial: readBigSum(paidRows),
    paidCount,
    matchRatePct: resolvedTotal > 0 ? Math.round((paidCount / resolvedTotal) * 1000) / 10 : 0,
    pendingCount: readCount(pendingRows),
    unmatchedCount: readCount(unmatchedRows),
    failedWebhooksCount: readCount(webhookFailRows),
    onlineDevicesCount: deviceRows.filter(
      (d) => d.status === 'active' && Boolean(d.lastHeartbeatAt && d.lastHeartbeatAt >= activeCutoff),
    ).length,
    totalDevicesCount: deviceRows.length,
    paymentLinksCreated: readCount(linksCreatedRows),
    paymentLinksViewed: readCount(linksViewedRows),
    paymentLinksPaid: readCount(linksPaidRows),
  };
}

export async function fetchAndBuildOrderSummary(db: DrizzleDb, scopeIds: string[]) {
  const activeCutoff = new Date(Date.now() - 180_000);
  const [counts, linkCounts, seriesData] = await Promise.all([
    fetchRawSummaryQueries(db, scopeIds),
    fetchPaymentLinkCounts(db, scopeIds),
    fetchSummarySeriesAndActivity(db, scopeIds),
  ]);

  const [paidRecent30d, unmatchedRecent14d, recentPaidOrders, recentUnmatchedMsgs] = seriesData;
  const revMap = new Map(
    paidRecent30d.map((r) => [r.day, { paid_total_rial: Number(BigInt(r.totalSum)), paid_count: r.totalCount }]),
  );
  const unmMap = new Map(unmatchedRecent14d.map((r) => [r.day, r.totalCount]));

  return {
    ...formatSummaryOverviewCounts(counts, linkCounts, activeCutoff),
    revenueSeries30d: buildDailySeries(30, (dateIso, key) => ({
      date_iso: dateIso,
      paid_total_rial: revMap.get(key)?.paid_total_rial ?? 0,
      paid_count: revMap.get(key)?.paid_count ?? 0,
    })),
    unmatchedSeries14d: buildDailySeries(14, (dateIso, key) => ({
      date_iso: dateIso,
      unmatched_count: unmMap.get(key) ?? 0,
    })),
    recentActivity: buildRecentActivityFeed(recentPaidOrders, recentUnmatchedMsgs),
  };
}

export function buildOrderDetailTimeline(params: {
  order: typeof orders.$inferSelect;
  inbounds: Array<typeof inboundMessages.$inferSelect>;
  deliveries: Array<typeof webhookDeliveries.$inferSelect>;
}): OrderTimelineEntry[] {
  const { order, inbounds, deliveries } = params;
  const timeline: OrderTimelineEntry[] = [
    {
      type: 'order.reserved',
      at: order.reservedAt.toISOString(),
      detail: {
        base_amount_rial: bigIntRialToSafeNumber(order.baseAmountRial),
        code: order.code,
        total_amount_rial: bigIntRialToSafeNumber(order.totalAmountRial),
      },
    },
    ...inbounds.map((inbound) => ({
      type: 'inbound.matched',
      at: inbound.receivedAt.toISOString(),
      detail: {
        inbound_id: inbound.id,
        source: inbound.source,
        sender: inbound.sender,
        bank_ts: inbound.bankTs.toISOString(),
      },
    })),
  ];

  if (order.paidAt) {
    timeline.push({
      type: 'order.paid',
      at: order.paidAt.toISOString(),
      detail: { matched_inbound_id: order.matchedInboundId },
    });
  } else if (order.status === 'cancelled') {
    timeline.push({ type: 'order.cancelled', at: order.updatedAt.toISOString(), detail: {} });
  } else if (order.status === 'cooling' || order.status === 'expired') {
    timeline.push({
      type: `order.${order.status}`,
      at: order.updatedAt.toISOString(),
      detail: { expires_at: order.expiresAt.toISOString() },
    });
  }

  for (const del of deliveries) {
    timeline.push({
      type: `webhook.${del.status}`,
      at: (del.sentAt ?? del.createdAt).toISOString(),
      detail: { delivery_id: del.id, event: del.event, attempts: del.attempts, response_code: del.responseCode },
    });
  }
  return timeline.sort((a, b) => a.at.localeCompare(b.at));
}
