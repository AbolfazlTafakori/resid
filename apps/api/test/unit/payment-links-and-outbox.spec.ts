import { HttpStatus } from '@nestjs/common';
import { ERROR_CODES, WEBHOOK_OUTBOX_RETRY_DELAYS_MS } from '@resid/shared';
import { hmacSha256Hex, sealSecret } from '@resid/shared/server';
import type { Response } from 'express';
import { describe, expect, it, vi } from 'vitest';
import type { AppConfigService } from '../../src/common/config/app-config.service';
import type { DrizzleService } from '../../src/common/db/drizzle.service';
import type { PinoLoggerService } from '../../src/common/logger/pino-logger.service';
import type { MetricsService } from '../../src/common/metrics/metrics.service';
import type { RedisService } from '../../src/common/redis/redis.service';
import type { AdminAuthContext } from '../../src/common/types/auth.types';
import type { AuditService } from '../../src/modules/audit/audit.service';
import type { IngestService } from '../../src/modules/ingest/ingest.service';
import { PaymentLinksAdminService } from '../../src/modules/payment-links/payment-links-admin.service';
import { PaymentLinksPublicService } from '../../src/modules/payment-links/payment-links-public.service';
import type { PaymentLinksRepository } from '../../src/modules/payment-links/payment-links.repository';
import type { PaymentLinksService } from '../../src/modules/payment-links/payment-links.service';
import type { OrderEffectsService } from '../../src/worker/order-effects.service';
import { computeOutboxRetryDelayMs } from '../../src/worker/queue.service';
import { WebhookDeliveryProcessor } from '../../src/worker/webhook-delivery.processor';

const ENC_KEY = 'unit-test-master-encryption-key-32bytes!!';

describe('Phase 5 Payment Links & Outbox Webhooks (Unit)', () => {
  it('maps exact 6-attempt webhook retry delays (1m, 5m, 30m, 2h, 12h, 24h)', () => {
    const delays = [1, 2, 3, 4, 5, 6].map((attempt) =>
      computeOutboxRetryDelayMs(attempt, 10_000),
    );
    expect(delays).toEqual([...WEBHOOK_OUTBOX_RETRY_DELAYS_MS]);
  });

  it('signs outbox deliveries with timestamp + "." + rawBody and blocks disabled endpoints', async () => {
    const endpointSecret = 'rwh_endpoint_secret_test_12345';
    const sealedEndpointSecret = sealSecret(endpointSecret, ENC_KEY);
    let currentEndpointActive = true;
    const updates: Array<Record<string, unknown>> = [];

    const deliveryRow = {
      id: 'del-out-1',
      merchantId: 'merch-1',
      orderId: 'ord-1',
      eventId: 'evt-1',
      endpointId: 'ep-1',
      targetUrl: 'https://bot.example.ir/webhook',
      event: 'payment_link.paid',
      payload: {
        id: 'evt-1',
        event: 'payment_link.paid',
        created_at: '2026-12-07T06:00:00.000Z',
        data: { payment_link_id: 'K9vP2mNxQ8rT4wYb7cJd3fGh', total_rial: 10182, status: 'paid' },
      },
      status: 'pending' as const,
      attempts: 0,
    };

    const drizzle = {
      db: {
        select: vi.fn(() => ({
          from: vi.fn((table: unknown) => {
            const tblName = String((table as Record<symbol, unknown>)[Symbol.for('drizzle:Name')]);
            if (tblName === 'webhook_endpoints') {
              return {
                where: vi.fn(() => ({
                  limit: vi.fn(async () => [
                    {
                      id: 'ep-1',
                      merchantId: 'merch-1',
                      url: 'https://bot.example.ir/webhook',
                      secretEncrypted: sealedEndpointSecret,
                      events: [],
                      active: currentEndpointActive,
                    },
                  ]),
                })),
              };
            }
            return {
              innerJoin: vi.fn(() => ({
                where: vi.fn(() => ({
                  limit: vi.fn(async () => [
                    {
                      delivery: deliveryRow,
                      merchant: { id: 'merch-1', webhookUrl: null, webhookSecret: null },
                    },
                  ]),
                })),
              })),
            };
          }),
        })),
        update: vi.fn(() => ({
          set: vi.fn((vals: Record<string, unknown>) => {
            updates.push(vals);
            return { where: vi.fn(async () => undefined) };
          }),
        })),
      },
    } as unknown as DrizzleService;

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (_url, init) => {
      const hdrs = init?.headers as Record<string, string>;
      const body = init?.body as string;
      const ts = hdrs['X-Resid-Timestamp'] ?? '';
      const expected = `sha256=${hmacSha256Hex(`${ts}.${body}`, endpointSecret)}`;
      expect(hdrs['X-Resid-Signature']).toBe(expected);
      expect(hdrs['X-Resid-Event']).toBe('payment_link.paid');
      expect(hdrs['X-Resid-Event-Id']).toBe('evt-1');
      return new Response('OK', { status: 200 });
    });

    const processor = new WebhookDeliveryProcessor(
      drizzle,
      { env: { APP_ENCRYPTION_KEY: ENC_KEY, WEBHOOK_BACKOFF_MS: 10_000 }, previousEncryptionKeys: [] } as unknown as AppConfigService,
      { info: vi.fn(), warn: vi.fn() } as unknown as PinoLoggerService,
      { incCounter: vi.fn() } as unknown as MetricsService,
    );

    await processor.processDelivery('del-out-1', 1, 6);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(updates[0]?.status).toBe('sent');

    currentEndpointActive = false;
    await processor.processDelivery('del-out-1', 1, 6);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(updates[1]?.status).toBe('failed');
    expect(updates[1]?.lastError).toContain('disabled');
    fetchSpy.mockRestore();
  });

  it('excludes PII and card holder unless exposeCardHolder is opted in and enforces public rate limit', async () => {
    let exposeCardHolder = false;
    let exposeCardNumber = true;
    let status: 'pending' | 'expired' = 'pending';
    const now = new Date('2026-12-07T06:00:00Z');
    const repo = {
      findPublicJoinByPublicId: vi.fn(async () => ({
        link: {
          id: 'internal-uuid-secret',
          publicId: 'K9vP2mNxQ8rT4wYb7cJd3fGh',
          merchantId: 'merch-internal-uuid',
          orderId: 'ord-internal-uuid',
          cardId: 'card-internal-uuid',
          orderRef: 'ORD-PUB-1',
          customerRef: 'cust-secret-ref',
          callbackUrl: 'https://merchant.test/cb',
          baseAmountRial: 10000n,
          code: 182,
          totalAmountRial: 10182n,
          status,
          expiresAt: new Date(now.getTime() + 900_000),
          viewedAt: now,
          paidAt: null,
          cancelledAt: null,
          expiredAt: null,
          inboundSource: null,
          metadata: { secretNote: 'internal' },
          createdAt: now,
          updatedAt: now,
        },
        merchantName: 'فروشگاه تست',
        merchantSettings: { exposeCardHolder, exposeCardNumber, supportTelegram: '@test_support' },
        cardMasked: '6037-99**-****-1234',
        cardEncrypted: sealSecret('6037997512341234', ENC_KEY),
        bankCode: 'melli',
        ownerName: 'علی رضایی',
      })),
    } as unknown as PaymentLinksRepository;

    let allowBucket = true;
    const redis = {
      consumeTokenBucket: vi.fn(async () => ({
        allowed: allowBucket,
        remaining: allowBucket ? 29 : 0,
        retryAfterSeconds: allowBucket ? 0 : 12,
      })),
    } as unknown as RedisService;

    const svc = new PaymentLinksPublicService(
      repo,
      { env: { APP_ENCRYPTION_KEY: ENC_KEY }, previousEncryptionKeys: [] } as unknown as AppConfigService,
      redis,
      { enqueueWebhookDeliveries: vi.fn() } as unknown as OrderEffectsService,
    );

    const hiddenHolderRes = await svc.getPublicLink('K9vP2mNxQ8rT4wYb7cJd3fGh');
    expect(hiddenHolderRes.card_holder_name).toBeNull();
    expect(hiddenHolderRes.card_number).toBe('6037997512341234');
    expect(hiddenHolderRes.is_card_masked).toBe(false);
    expect(hiddenHolderRes.brand).toMatchObject({
      accent: '#0055FF',
      radius: 'lg',
      font_scale: 1,
      show_powered_by: true,
    });
    expect(JSON.stringify(hiddenHolderRes)).not.toContain('internal-uuid-secret');
    expect(JSON.stringify(hiddenHolderRes)).not.toContain('ord-internal-uuid');
    expect(JSON.stringify(hiddenHolderRes)).not.toContain('cust-secret-ref');

    exposeCardHolder = true;
    exposeCardNumber = false;
    const maskedHolderRes = await svc.getPublicLink('K9vP2mNxQ8rT4wYb7cJd3fGh');
    expect(maskedHolderRes.card_holder_name).toBe('علی رضایی');
    expect(maskedHolderRes.card_number).toBe('6037-99**-****-1234');
    expect(maskedHolderRes.is_card_masked).toBe(true);

    exposeCardNumber = true;
    status = 'expired';
    const closedRes = await svc.getPublicLink('K9vP2mNxQ8rT4wYb7cJd3fGh');
    expect(closedRes.card_number).toBe('6037-99**-****-1234');
    expect(closedRes.is_card_masked).toBe(true);
    expect(closedRes.card_holder_name).toBeNull();

    const lookups = vi.mocked(repo.findPublicJoinByPublicId).mock.calls.length;
    for (const malformed of ['\u0000', "x'--", 'a'.repeat(65), '']) {
      await expect(svc.getPublicLink(malformed)).rejects.toMatchObject({ status: 404 });
    }
    expect(repo.findPublicJoinByPublicId).toHaveBeenCalledTimes(lookups);

    const headers: Record<string, string> = {};
    const mockRes = { setHeader: (k: string, v: string) => { headers[k] = v; } } as unknown as Response;
    allowBucket = false;
    await expect(svc.enforcePublicRateLimit(mockRes, 'pub-pl:1.2.3.4', 30)).rejects.toMatchObject({
      status: HttpStatus.TOO_MANY_REQUESTS,
      code: ERROR_CODES.RATE_LIMITED,
    });
    expect(headers['Cache-Control']).toBe('private, no-store');
    expect(headers['Retry-After']).toBe('12');
  });

  it('passes a shop brand through the legacy /p payment-link payload without leaking internal fields', async () => {
    const now = new Date('2026-12-07T06:00:00Z');
    const repo = {
      findPublicJoinByPublicId: vi.fn(async () => ({
        link: {
          publicId: 'legacy-link-1',
          merchantId: 'merchant-internal',
          orderId: 'order-internal',
          orderRef: 'ORD-LEGACY-1',
          callbackUrl: null,
          baseAmountRial: 500_000n,
          code: 182,
          totalAmountRial: 500_182n,
          status: 'pending' as const,
          expiresAt: new Date(now.getTime() + 900_000),
          viewedAt: now,
          paidAt: null,
          cancelledAt: null,
          expiredAt: null,
          inboundSource: null,
          metadata: { privateNote: 'must stay private' },
          createdAt: now,
          updatedAt: now,
        },
        merchantName: 'فروشگاه آبی',
        merchantSettings: {
          exposeCardHolder: false,
          exposeCardNumber: false,
          supportTelegram: null,
          supportPhone: null,
          hidePoweredBy: false,
        },
        cardMasked: '6037-99**-****-1234',
        cardEncrypted: null,
        bankCode: 'melli',
        ownerName: 'مالک داخلی',
        brand: {
          accentColor: '#123456',
          bgColor: '#F7F9FD',
          radius: 'md',
          fontScale: '1.05',
          logoUrl: '/brand/merchant/logo.png',
          logoPosition: 'center',
          instructionsText: 'راهنمای پرداخت',
          successText: 'پرداخت شما ثبت شد',
          showPoweredBy: false,
        },
        merchantWebhookSecret: null,
      })),
    } as unknown as PaymentLinksRepository;
    const svc = new PaymentLinksPublicService(
      repo,
      { env: { APP_ENCRYPTION_KEY: ENC_KEY }, previousEncryptionKeys: [] } as unknown as AppConfigService,
      { consumeTokenBucket: vi.fn() } as unknown as RedisService,
      { enqueueWebhookDeliveries: vi.fn() } as unknown as OrderEffectsService,
    );

    const payload = await svc.getPublicLink('legacy-link-1');
    expect(payload).toMatchObject({
      id: 'legacy-link-1',
      merchant_name: 'فروشگاه آبی',
      brand: {
        accent: '#123456',
        bg: '#F7F9FD',
        radius: 'md',
        font_scale: 1.05,
        logo_url: '/brand/merchant/logo.png',
        logo_position: 'center',
        instructions_text: 'راهنمای پرداخت',
        success_text: 'پرداخت شما ثبت شد',
        show_powered_by: false,
      },
    });
    expect(JSON.stringify(payload)).not.toContain('merchant-internal');
    expect(JSON.stringify(payload)).not.toContain('privateNote');
  });

  it('blocks simulatePayment when ALLOW_SIMULATE_PAYMENT is disabled', async () => {
    const adminSvc = new PaymentLinksAdminService(
      {} as PaymentLinksRepository,
      {} as IngestService,
      { env: { ALLOW_SIMULATE_PAYMENT: false } } as unknown as AppConfigService,
      {} as AuditService,
      {} as PaymentLinksService,
    );
    const admin: AdminAuthContext = {
      userId: 'u1',
      email: 'a@test.local',
      mustChangePassword: false,
      totpEnabled: true,
      memberships: [{ merchantId: 'm1', role: 'owner' }],
    };

    await expect(adminSvc.simulatePayment(admin, 'K9vP2mNxQ8rT4wYb7cJd3fGh', '127.0.0.1')).rejects.toMatchObject({
      status: HttpStatus.FORBIDDEN,
      code: ERROR_CODES.SIMULATE_PAYMENT_DISABLED,
    });
  });
});
