import { HttpStatus, Injectable } from '@nestjs/common';
import { type AlertRule, type AlertSeverity, ERROR_CODES } from '@resid/shared';
import { AppConfigService } from '../../common/config/app-config.service';
import { AppProblemException } from '../../common/errors/problem.exception';
import { PinoLoggerService } from '../../common/logger/pino-logger.service';
import { TenancyService } from '../../common/tenancy/tenancy.service';
import type { AdminAuthContext } from '../../common/types/auth.types';
import { AlertsRepository } from './alerts.repository';

const RULE_COOLDOWN_MS = 30 * 60 * 1000;
const TEHRAN_OFFSET_MS = 210 * 60 * 1000; // Asia/Tehran UTC+03:30 year-round

function toPersianDigits(val: string | number | bigint): string {
  const digits = '۰۱۲۳۴۵۶۷۸۹';
  return String(val).replace(/\d/g, (d) => digits[Number(d)] ?? d);
}

function formatTomanCommas(rial: bigint): string {
  const toman = rial / 10n;
  const formatted = toman.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '٬');
  return `${toPersianDigits(formatted)} تومان`;
}

export function computePreviousTehranDayBounds(now: Date = new Date()): {
  from: Date;
  to: Date;
  tehranDateStr: string;
} {
  const tehranNowMs = now.getTime() + TEHRAN_OFFSET_MS;
  const tehranNow = new Date(tehranNowMs);
  const todayMidnightTehranUtcMs =
    Date.UTC(tehranNow.getUTCFullYear(), tehranNow.getUTCMonth(), tehranNow.getUTCDate()) -
    TEHRAN_OFFSET_MS;
  const yesterdayMidnightUtcMs = todayMidnightTehranUtcMs - 24 * 60 * 60 * 1000;
  const yTehran = new Date(yesterdayMidnightUtcMs + TEHRAN_OFFSET_MS);
  const tehranDateStr = `${yTehran.getUTCFullYear()}-${String(yTehran.getUTCMonth() + 1).padStart(2, '0')}-${String(yTehran.getUTCDate()).padStart(2, '0')}`;
  return {
    from: new Date(yesterdayMidnightUtcMs),
    to: new Date(todayMidnightTehranUtcMs),
    tehranDateStr,
  };
}

@Injectable()
export class AlertsService {
  constructor(
    private readonly repo: AlertsRepository,
    private readonly config: AppConfigService,
    private readonly tenancy: TenancyService,
    private readonly logger: PinoLoggerService,
  ) {}

  async list(
    admin: AdminAuthContext,
    query: { merchant_id?: string; unread_only?: boolean; page: number; limit: number },
  ) {
    const allowedMerchantIds = admin.memberships.map((m) => m.merchantId);
    const scopedMerchantId = await this.tenancy.resolveMerchantScope(
      query.merchant_id,
      allowedMerchantIds,
    );

    const res = await this.repo.listPaginated({
      allowedMerchantIds,
      merchantId: scopedMerchantId,
      unreadOnly: query.unread_only,
      page: query.page,
      limit: query.limit,
    });

    return {
      items: res.items.map((a) => ({
        id: a.id,
        merchant_id: a.merchantId,
        rule: a.rule,
        severity: a.severity,
        entity_id: a.entityId,
        title: a.title,
        message: a.message,
        metadata: a.metadata,
        read_at: a.readAt?.toISOString() ?? null,
        created_at: a.createdAt.toISOString(),
      })),
      total: res.total,
      unread_count: res.unreadCount,
      page: query.page,
      limit: query.limit,
    };
  }

  async markRead(admin: AdminAuthContext, alertId: string) {
    const updated = await this.repo.markRead(
      alertId,
      admin.memberships.map((m) => m.merchantId),
    );
    if (!updated) {
      throw new AppProblemException({
        status: HttpStatus.NOT_FOUND,
        code: ERROR_CODES.NOT_FOUND,
        title: 'Alert Not Found',
        detail: 'Alert not found or inaccessible',
      });
    }
    return {
      id: updated.id,
      read_at: updated.readAt?.toISOString() ?? null,
    };
  }

  async markAllRead(admin: AdminAuthContext) {
    await this.repo.markAllRead(admin.memberships.map((m) => m.merchantId));
    return { ok: true };
  }

  async dispatchAlert(params: {
    merchantId: string | null;
    rule: AlertRule;
    severity: AlertSeverity;
    entityId: string | null;
    dedupeKey: string;
    title: string;
    message: string;
    metadata?: Record<string, unknown>;
    bypassRateLimit?: boolean;
    now?: Date;
  }): Promise<boolean> {
    const now = params.now ?? new Date();
    if (!params.bypassRateLimit) {
      const recent = await this.repo.hasRecentAlert(
        params.dedupeKey,
        new Date(now.getTime() - RULE_COOLDOWN_MS),
      );
      if (recent) {
        return false;
      }
    }

    await this.repo.insertAlert({
      merchantId: params.merchantId,
      rule: params.rule,
      severity: params.severity,
      entityId: params.entityId,
      dedupeKey: params.dedupeKey,
      title: params.title,
      message: params.message,
      metadata: params.metadata ?? {},
    });

    await this.sendTelegramNotification(`${params.title}\n${params.message}`);
    return true;
  }

  async sendTelegramNotification(text: string): Promise<void> {
    const botToken = this.config.env.TELEGRAM_BOT_TOKEN?.trim();
    const chatId = this.config.env.TELEGRAM_CHAT_ID?.trim();
    if (!botToken || !chatId) {
      return;
    }
    try {
      const response = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          text,
          disable_web_page_preview: true,
        }),
        signal: AbortSignal.timeout(5_000),
      });
      if (!response.ok) {
        this.logger.warn('telegram_alert_failed', { statusCode: response.status });
      }
    } catch (err: unknown) {
      this.logger.warn('telegram_alert_error', {
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  private async evaluateOfflineDeviceAlerts(now: Date): Promise<number> {
    const offlineDevices = await this.repo.findOfflineDevices(new Date(now.getTime() - 5 * 60_000));
    let count = 0;
    for (const dev of offlineDevices) {
      const sent = await this.dispatchAlert({
        merchantId: dev.merchantId,
        rule: 'device_offline',
        severity: 'critical',
        entityId: dev.id,
        dedupeKey: `device_offline:${dev.id}`,
        title: `هشدار قطع ارتباط دستگاه: ${dev.label}`,
        message: `بیش از ۵ دقیقه از آخرین ضربان قلب دستگاه «${dev.label}» گذشته است. اتصال اینترنت، باتری و دسترسی پس‌زمینه گوشی را بررسی کنید.`,
        metadata: { deviceId: dev.id, lastHeartbeatAt: dev.lastHeartbeatAt?.toISOString() ?? null },
        now,
      });
      if (sent) count++;
    }
    return count;
  }

  private async evaluateWaitingUnmatchedAlerts(now: Date): Promise<number> {
    const waitingGroups = await this.repo.findWaitingUnmatchedByMerchant(new Date(now.getTime() - 10 * 60_000));
    let count = 0;
    for (const grp of waitingGroups) {
      const sent = await this.dispatchAlert({
        merchantId: grp.merchantId,
        rule: 'unmatched_waiting',
        severity: 'warning',
        entityId: grp.merchantId,
        dedupeKey: `unmatched_waiting:${grp.merchantId}`,
        title: `صف مغایرت در انتظار بررسی (${grp.merchantName})`,
        message: `${toPersianDigits(grp.waitingCount)} پیامک واریز بیش از ۱۰ دقیقه در صف تطبیق دستی باقی مانده است.`,
        metadata: { waitingCount: grp.waitingCount },
        now,
      });
      if (sent) count++;
    }
    return count;
  }

  private async evaluateWebhookFailingAlerts(now: Date): Promise<number> {
    const activeMerchants = await this.repo.findActiveMerchants();
    let count = 0;
    for (const m of activeMerchants) {
      const recent = await this.repo.getRecentWebhookStatusesForMerchant(m.id, 3);
      if (recent.length < 3 || !recent.every((d) => d.status === 'failed')) continue;
      const sent = await this.dispatchAlert({
        merchantId: m.id,
        rule: 'webhook_failing',
        severity: 'critical',
        entityId: m.id,
        dedupeKey: `webhook_failing:${m.id}`,
        title: `خطای مکرر ارسال وب‌هوک (${m.name})`,
        message: `۳ تلاش متوالی ارسال وب‌هوک برای فروشگاه «${m.name}» با شکست مواجه شد. نشانی وب‌هوک و در دسترس بودن سرور مقصد را بررسی کنید.`,
        metadata: { consecutiveFailures: recent.length },
        now,
      });
      if (sent) count++;
    }
    return count;
  }

  private async evaluateLowMatchRateAlerts(now: Date): Promise<number> {
    const hourlyStats = await this.repo.getLastHourInboundStats(new Date(now.getTime() - 60 * 60_000));
    let count = 0;
    for (const st of hourlyStats) {
      if (st.totalCount < 10) continue;
      const rate = st.matchedCount / st.totalCount;
      if (rate >= 0.5) continue;
      const pct = Math.round(rate * 100);
      const sent = await this.dispatchAlert({
        merchantId: st.merchantId,
        rule: 'match_rate_low',
        severity: 'warning',
        entityId: st.merchantId,
        dedupeKey: `match_rate_low:${st.merchantId}`,
        title: `افت نرخ تطبیق پیامک‌ها (${st.merchantName})`,
        message: `نرخ تطبیق خودکار در یک ساعت گذشته برای «${st.merchantName}» به ${toPersianDigits(pct)}٪ رسید (${toPersianDigits(st.matchedCount)} از ${toPersianDigits(st.totalCount)}).`,
        metadata: { totalCount: st.totalCount, matchedCount: st.matchedCount, matchRatePct: pct },
        now,
      });
      if (sent) count++;
    }
    return count;
  }

  async evaluateRules(now: Date = new Date()): Promise<number> {
    let total = 0;
    total += await this.evaluateOfflineDeviceAlerts(now);
    total += await this.evaluateWaitingUnmatchedAlerts(now);
    total += await this.evaluateWebhookFailingAlerts(now);
    total += await this.evaluateLowMatchRateAlerts(now);
    return total;
  }

  async runDailySummary(now: Date = new Date()): Promise<void> {
    const { from, to, tehranDateStr } = computePreviousTehranDayBounds(now);
    const dedupeKey = `daily_summary:${tehranDateStr}`;
    const alreadySent = await this.repo.hasRecentAlert(
      dedupeKey,
      new Date(now.getTime() - 20 * 60 * 60_000),
    );
    if (alreadySent) {
      return;
    }

    const metrics = await this.repo.getDailyMetrics(from, to);
    const totalOffline = metrics.offlineByDevice.reduce((acc, item) => acc + item.episodes, 0);
    const offlineDetail =
      metrics.offlineByDevice.length > 0
        ? metrics.offlineByDevice
            .map((d) => `${d.deviceId}: ${toPersianDigits(d.episodes)} بار`)
            .join('، ')
        : 'بدون قطعی';

    const message = [
      `تعداد سفارش‌های پرداخت‌شده دیروز: ${toPersianDigits(metrics.paidCount)} سفارش`,
      `مجموع فروش تاییدشده: ${formatTomanCommas(metrics.paidTotalRial)}`,
      `مغایرت‌های باز / بررسی‌شده: ${toPersianDigits(metrics.unmatchedOpened)} باز / ${toPersianDigits(metrics.unmatchedResolved)} حل‌شده`,
      `رویدادهای قطعی دستگاه (${toPersianDigits(totalOffline)} مورد): ${offlineDetail}`,
    ].join('\n');

    await this.dispatchAlert({
      merchantId: null,
      rule: 'daily_summary',
      severity: 'info',
      entityId: tehranDateStr,
      dedupeKey,
      title: `گزارش روزانه درگاه رسید (${tehranDateStr})`,
      message,
      metadata: {
        tehranDate: tehranDateStr,
        paidCount: metrics.paidCount,
        paidTotalRial: metrics.paidTotalRial.toString(),
        unmatchedOpened: metrics.unmatchedOpened,
        unmatchedResolved: metrics.unmatchedResolved,
        offlineByDevice: metrics.offlineByDevice,
      },
      bypassRateLimit: true,
      now,
    });
  }
}
