import { describe, expect, it, vi } from 'vitest';
import type { AppConfigService } from '../../src/common/config/app-config.service';
import type { PinoLoggerService } from '../../src/common/logger/pino-logger.service';
import { TenancyService } from '../../src/common/tenancy/tenancy.service';
import type { AlertsRepository } from '../../src/modules/alerts/alerts.repository';
import { AlertsService, computePreviousTehranDayBounds } from '../../src/modules/alerts/alerts.service';

describe('AlertsService rules, 30-min rate limit, and daily Tehran summary', () => {
  it('dispatches all 4 alert rules and enforces 30-minute per-rule rate limiting', async () => {
    const recentKeys = new Set<string>();
    const inserted: Array<{ rule: string; dedupeKey: string }> = [];

    const repo = {
      hasRecentAlert: vi.fn(async (dedupeKey: string) => recentKeys.has(dedupeKey)),
      insertAlert: vi.fn(async (row: { rule: string; dedupeKey: string }) => {
        recentKeys.add(row.dedupeKey);
        inserted.push(row);
        return { id: 'a-1', ...row };
      }),
      findOfflineDevices: vi.fn(async () => [
        { id: 'dev-1', merchantId: 'm-1', label: 'گوشی صندوق', lastHeartbeatAt: null },
      ]),
      findWaitingUnmatchedByMerchant: vi.fn(async () => [
        { merchantId: 'm-1', merchantName: 'فروشگاه', waitingCount: 2 },
      ]),
      findActiveMerchants: vi.fn(async () => [{ id: 'm-1', name: 'فروشگاه' }]),
      getRecentWebhookStatusesForMerchant: vi.fn(async () => [
        { id: 'w1', status: 'failed' },
        { id: 'w2', status: 'failed' },
        { id: 'w3', status: 'failed' },
      ]),
      getLastHourInboundStats: vi.fn(async () => [
        { merchantId: 'm-1', merchantName: 'فروشگاه', totalCount: 10, matchedCount: 4 },
      ]),
      getDailyMetrics: vi.fn(),
    } as unknown as AlertsRepository;

    const config = {
      isSingleTenant: false,
      env: { TELEGRAM_BOT_TOKEN: '', TELEGRAM_CHAT_ID: '' },
    } as unknown as AppConfigService;
    const tenancy = new TenancyService(config, {} as never);
    const logger = { warn: vi.fn() } as unknown as PinoLoggerService;

    const service = new AlertsService(repo, config, tenancy, logger);

    const firstCount = await service.evaluateRules(new Date('2026-12-06T12:00:00Z'));
    expect(firstCount).toBe(4);
    expect(inserted.map((a) => a.rule)).toEqual([
      'device_offline',
      'unmatched_waiting',
      'webhook_failing',
      'match_rate_low',
    ]);

    // Running again within 30 minutes rate-limits every rule
    const secondCount = await service.evaluateRules(new Date('2026-12-06T12:15:00Z'));
    expect(secondCount).toBe(0);
    expect(inserted).toHaveLength(4);
  });

  it('computes previous Asia/Tehran day bounds accurately at 09:00 Tehran', () => {
    // 09:00 Asia/Tehran on 2026-12-06 == 05:30 UTC on 2026-12-06
    const now = new Date('2026-12-06T05:30:00.000Z');
    const bounds = computePreviousTehranDayBounds(now);
    expect(bounds.tehranDateStr).toBe('2026-12-05');
    // 2026-12-05 00:00:00+03:30 == 2026-12-04T20:30:00.000Z
    expect(bounds.from.toISOString()).toBe('2026-12-04T20:30:00.000Z');
    expect(bounds.to.toISOString()).toBe('2026-12-05T20:30:00.000Z');
  });
});
