import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import type { AppConfigService } from '../../src/common/config/app-config.service';
import type { DrizzleService } from '../../src/common/db/drizzle.service';
import type { AuditService } from '../../src/modules/audit/audit.service';
import { AppReleasesService } from '../../src/modules/app-releases/app-releases.service';
import { MetricsService } from '../../src/common/metrics/metrics.service';

describe('AppReleasesService & MetricsService', () => {
  it('mints and validates short-lived signed APK download tokens cleanly', () => {
    const tmpDir = path.join(os.tmpdir(), 'resid-releases-unit');
    const config = {
      env: {
        APP_ENCRYPTION_KEY: 'unit-test-encryption-key-32-chars!!',
        APP_RELEASES_DIR: tmpDir,
        PUBLIC_BASE_URL: 'https://gw.example.com',
      },
    } as unknown as AppConfigService;
    const service = new AppReleasesService(
      {} as DrizzleService,
      config,
      { log: vi.fn() } as unknown as AuditService,
    );

    const nowMs = 1_796_500_000_000;
    const token = service.mintDownloadToken('rel-1', 'dev-1', nowMs);
    expect(service.verifyDownloadToken('rel-1', token, nowMs + 60_000)).toBe(true);
    expect(service.verifyDownloadToken('rel-other', token, nowMs + 60_000)).toBe(false);
    expect(service.verifyDownloadToken('rel-1', token, nowMs + 20 * 60_000)).toBe(false);
    expect(service.verifyDownloadToken('rel-1', `${token}tampered`, nowMs + 60_000)).toBe(false);
    void fs.rm(tmpDir, { recursive: true, force: true });
  });

  it('formats required Prometheus metrics including ingest_latency_seconds histogram', () => {
    const metrics = new MetricsService();
    metrics.incCounter('orders_reserved_total', { merchantId: 'm1' });
    metrics.incCounter('orders_paid_total', { merchantId: 'm1' });
    metrics.incCounter('unmatched_total', { merchantId: 'm1' });
    metrics.incCounter('webhook_delivered_total', { event: 'order.paid' });
    metrics.incCounter('webhook_failed_total', { event: 'order.paid' });
    metrics.observeHistogram('ingest_latency_seconds', 0.042, { source: 'sms' });

    const text = metrics.toPrometheusText();
    expect(text).toContain('orders_reserved_total{merchantId="m1"} 1');
    expect(text).toContain('orders_paid_total{merchantId="m1"} 1');
    expect(text).toContain('unmatched_total{merchantId="m1"} 1');
    expect(text).toContain('webhook_delivered_total{event="order.paid"} 1');
    expect(text).toContain('webhook_failed_total{event="order.paid"} 1');
    expect(text).toContain('ingest_latency_seconds_bucket{le="0.05",source="sms"} 1');
    expect(text).toContain('ingest_latency_seconds_bucket{le="0.025",source="sms"} 0');
    expect(text).toContain('ingest_latency_seconds_bucket{le="+Inf",source="sms"} 1');
    expect(text).toContain('ingest_latency_seconds_count{source="sms"} 1');
  });
});
