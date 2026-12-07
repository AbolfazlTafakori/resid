import { HttpStatus } from '@nestjs/common';
import { ERROR_CODES } from '@resid/shared';
import { hmacSha256Hex, sealSecret } from '@resid/shared/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AppConfigService } from '../../src/common/config/app-config.service';
import type { DrizzleService } from '../../src/common/db/drizzle.service';
import type { PinoLoggerService } from '../../src/common/logger/pino-logger.service';
import type { MetricsService } from '../../src/common/metrics/metrics.service';
import type { TenancyService } from '../../src/common/tenancy/tenancy.service';
import type { AdminAuthContext } from '../../src/common/types/auth.types';
import type { AuditService } from '../../src/modules/audit/audit.service';
import type { WebhooksRepository } from '../../src/modules/webhooks/webhooks.repository';
import { WebhooksService } from '../../src/modules/webhooks/webhooks.service';
import { OrderExpiryProcessor } from '../../src/worker/order-expiry.processor';
import type { QueueService } from '../../src/worker/queue.service';
import { WebhookDeliveryProcessor } from '../../src/worker/webhook-delivery.processor';

function createAdminCtx(merchantId = 'merch-1'): AdminAuthContext {
  return {
    userId: 'user-1',
    email: 'admin@resid.local',
    mustChangePassword: false,
    totpEnabled: true,
    memberships: [{ merchantId, role: 'owner' }],
  };
}

function makeOrderRow(overrides: Partial<{
  id: string;
  merchantId: string;
  status: 'pending' | 'cooling' | 'paid' | 'expired' | 'cancelled';
  expiresAt: Date;
  cooldownUntil: Date;
  totalAmountRial: bigint;
  merchantOrderRef: string;
}> = {}) {
  return {
    id: overrides.id ?? 'ord-1',
    merchantId: overrides.merchantId ?? 'merch-1',
    cardId: 'card-1',
    merchantOrderRef: overrides.merchantOrderRef ?? 'REF-1',
    baseAmountRial: 10000n,
    code: 45,
    totalAmountRial: overrides.totalAmountRial ?? 10045n,
    status: overrides.status ?? 'pending',
    reservedAt: new Date('2026-12-06T10:00:00Z'),
    expiresAt: overrides.expiresAt ?? new Date('2026-12-06T10:30:00Z'),
    cooldownUntil: overrides.cooldownUntil ?? new Date('2026-12-06T11:30:00Z'),
    paidAt: null,
    matchedInboundId: null,
    metadata: {},
    updatedAt: new Date('2026-12-06T10:00:00Z'),
  };
}

describe('WebhooksService and Worker Processors (D2, D5, D7)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('lists deliveries and replays existing webhook while rejecting missing IDs (WebhooksService)', async () => {
    const now = new Date('2026-12-06T12:00:00Z');
    const row = {
      id: 'del-1',
      merchantId: 'merch-1',
      orderId: 'ord-1',
      event: 'order.paid',
      payload: { event: 'order.paid' },
      status: 'failed' as const,
      attempts: 5,
      lastError: 'HTTP 500',
      nextRetryAt: null,
      sentAt: null,
      responseCode: 500,
      createdAt: now,
    };

    const repo = {
      findPaginated: vi.fn(async () => ({ items: [row], total: 1 })),
      findById: vi.fn(async (id: string) => (id === 'del-1' ? row : null)),
      resetForReplay: vi.fn(async () => ({ ...row, status: 'pending' as const, attempts: 0 })),
    } as unknown as WebhooksRepository;

    const tenancy = {
      resolveMerchantScope: vi.fn(async (req?: string) => req),
    } as unknown as TenancyService;
    const queue = {
      enqueueWebhookDelivery: vi.fn(async () => undefined),
    } as unknown as QueueService;
    const audit = { log: vi.fn(async () => undefined) } as unknown as AuditService;

    const service = new WebhooksService(repo, tenancy, queue, audit);
    const admin = createAdminCtx();

    const listRes = await service.list(admin, { page: 1, limit: 25 });
    expect(listRes.total).toBe(1);
    expect(listRes.items[0]?.id).toBe('del-1');

    await expect(service.replay(admin, 'missing-del', '127.0.0.1')).rejects.toMatchObject({
      status: HttpStatus.NOT_FOUND,
      code: ERROR_CODES.NOT_FOUND,
    });

    const replayed = await service.replay(admin, 'del-1', '127.0.0.1');
    expect(replayed.status).toBe('pending');
    expect(queue.enqueueWebhookDelivery).toHaveBeenCalledWith('del-1');
    expect(audit.log).toHaveBeenCalledTimes(1);

    // Fallback branch when resetForReplay returns null
    (repo.resetForReplay as ReturnType<typeof vi.fn>).mockResolvedValueOnce(null);
    const fallback = await service.replay(admin, 'del-1', '127.0.0.1');
    expect(fallback.id).toBe('del-1');
  });

  it('delivers signed webhooks idempotently, supports previousEncryptionKeys, and handles retries vs final fail (D2, D5)', async () => {
    const oldKey = 'old-master-key-for-webhook-test-32b!';
    const curKey = 'new-master-key-for-webhook-test-32b!';
    const sealedWebhookSecret = sealSecret('wh_secret_123', oldKey);

    let currentRecord: {
      delivery: {
        id: string;
        merchantId: string;
        orderId: string;
        event: string;
        payload: Record<string, unknown>;
        status: 'pending' | 'sent' | 'failed';
        attempts: number;
      };
      merchant: { id: string; webhookUrl: string | null; webhookSecret: string | null };
    } | null = null;

    const updateSets: Array<Record<string, unknown>> = [];
    const drizzle = {
      db: {
        select: vi.fn(() => ({
          from: vi.fn(() => ({
            innerJoin: vi.fn(() => ({
              where: vi.fn(() => ({
                limit: vi.fn(async () => (currentRecord ? [currentRecord] : [])),
              })),
            })),
          })),
        })),
        update: vi.fn(() => ({
          set: vi.fn((vals: Record<string, unknown>) => {
            updateSets.push(vals);
            return { where: vi.fn(async () => undefined) };
          }),
        })),
      },
    } as unknown as DrizzleService;

    const config = {
      env: { APP_ENCRYPTION_KEY: curKey, WEBHOOK_BACKOFF_MS: 10 },
      previousEncryptionKeys: [oldKey],
    } as unknown as AppConfigService;
    const logger = { info: vi.fn(), warn: vi.fn() } as unknown as PinoLoggerService;
    const metrics = { incCounter: vi.fn() } as unknown as MetricsService;

    const processor = new WebhookDeliveryProcessor(drizzle, config, logger, metrics);

    // 1. Missing record -> no-op
    await processor.processDelivery('missing-id');
    expect(updateSets).toHaveLength(0);

    // 2. Already sent -> idempotent D5 no-op
    currentRecord = {
      delivery: { id: 'del-1', merchantId: 'm1', orderId: 'o1', event: 'order.paid', payload: { x: 1 }, status: 'sent', attempts: 1 },
      merchant: { id: 'm1', webhookUrl: 'https://shop.test/hook', webhookSecret: sealedWebhookSecret },
    };
    await processor.processDelivery('del-1');
    expect(updateSets).toHaveLength(0);

    // 3. Missing webhookUrl -> marks failed cleanly
    currentRecord = {
      delivery: { id: 'del-2', merchantId: 'm1', orderId: 'o1', event: 'order.paid', payload: { x: 1 }, status: 'pending', attempts: 0 },
      merchant: { id: 'm1', webhookUrl: null, webhookSecret: null },
    };
    await processor.processDelivery('del-2', 1, 5);
    expect(updateSets[0]?.status).toBe('failed');

    // 4. Successful delivery verifies HMAC signature signed using rotated previous master key
    currentRecord = {
      delivery: { id: 'del-3', merchantId: 'm1', orderId: 'o1', event: 'order.paid', payload: { ok: true }, status: 'pending', attempts: 2 },
      merchant: { id: 'm1', webhookUrl: 'https://shop.test/hook', webhookSecret: sealedWebhookSecret },
    };
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (_url, init) => {
      const headers = init?.headers as Record<string, string>;
      const ts = headers['X-Resid-Timestamp'] ?? '';
      const expectedSig = `sha256=${hmacSha256Hex(`${init?.body as string}${ts}`, 'wh_secret_123')}`;
      expect(headers['X-Resid-Signature']).toBe(expectedSig);
      return new Response('OK', { status: 200 });
    });
    await processor.processDelivery('del-3', 3, 5);
    expect(updateSets[1]?.status).toBe('sent');
    expect(updateSets[1]?.attempts).toBe(3);

    // 5. Retryable HTTP 500 throws until final attempt, then final attempt marks failed without throwing
    fetchMock.mockResolvedValueOnce(new Response('Err', { status: 500, statusText: 'Internal Error' }));
    await expect(processor.processDelivery('del-3', 1, 5)).rejects.toThrow('HTTP 500');
    expect(updateSets[2]?.status).toBe('pending');

    fetchMock.mockRejectedValueOnce(new Error('network timeout'));
    await processor.processDelivery('del-3', 5, 5);
    expect(updateSets[3]?.status).toBe('failed');
  });

  it('guards order expiry transitions inside FOR UPDATE transactions against concurrent payments (D5, D7)', async () => {
    const queue = {
      enqueueOrderExpiry: vi.fn(async () => undefined),
      enqueueWebhookDelivery: vi.fn(async () => undefined),
    } as unknown as QueueService;
    const logger = { info: vi.fn(), warn: vi.fn() } as unknown as PinoLoggerService;

    let selectedOrders: Array<ReturnType<typeof makeOrderRow>> = [];
    let selectedWebhookUrl: string | null = 'https://shop.test/hook';
    const orderUpdates: Array<Record<string, unknown>> = [];
    const insertedWebhooks: Array<Record<string, unknown>> = [];

    const makeTx = () => ({
      select: vi.fn(() => ({
        from: vi.fn((table: unknown) => {
          const tableName = (table as Record<symbol, unknown>)[Symbol.for('drizzle:Name')];
          const isMerchants = typeof tableName === 'string' && tableName.includes('merchant');
          return {
            where: vi.fn(() => {
              if (isMerchants) {
                return {
                  limit: vi.fn(async () =>
                    selectedWebhookUrl ? [{ webhookUrl: selectedWebhookUrl }] : [],
                  ),
                };
              }
              return {
                for: vi.fn(async () => selectedOrders),
              };
            }),
          };
        }),
      })),
      update: vi.fn(() => ({
        set: vi.fn((vals: Record<string, unknown>) => {
          if ('status' in vals && 'expiredAt' in vals) {
            return {
              where: vi.fn(() => ({
                returning: vi.fn(async () => []),
              })),
            };
          }
          orderUpdates.push(vals);
          return { where: vi.fn(async () => undefined) };
        }),
      })),
      insert: vi.fn(() => ({
        values: vi.fn((vals: Record<string, unknown>) => {
          insertedWebhooks.push(vals);
          return { returning: vi.fn(async () => [{ id: 'del-exp-1' }]) };
        }),
      })),
    });

    const drizzle = {
      db: {
        transaction: vi.fn(async (cb: (tx: ReturnType<typeof makeTx>) => Promise<void>) => cb(makeTx())),
      },
    } as unknown as DrizzleService;

    const processor = new OrderExpiryProcessor(drizzle, queue, logger);
    const now = new Date('2026-12-06T10:35:00Z');

    // Concurrent auto-match already moved row to 'paid' -> FOR UPDATE re-check skips update!
    selectedOrders = [makeOrderRow({ id: 'ord-paid', status: 'paid' })];
    const paidRes = await processor.expireOrderById('ord-paid', now);
    expect(paidRes).toEqual({ movedToCooling: 0, movedToExpired: 0 });
    expect(orderUpdates).toHaveLength(0);

    // Pending past expiresAt with cooldownUntil in future -> moves to 'cooling' and enqueues webhook
    selectedOrders = [
      makeOrderRow({
        id: 'ord-cool',
        status: 'pending',
        expiresAt: new Date('2026-12-06T10:30:00Z'),
        cooldownUntil: new Date('2026-12-06T11:30:00Z'),
      }),
    ];
    const coolRes = await processor.expireOrderById('ord-cool', now);
    expect(coolRes).toEqual({ movedToCooling: 1, movedToExpired: 0 });
    expect(orderUpdates[0]?.status).toBe('cooling');
    expect(insertedWebhooks).toHaveLength(1);
    expect(queue.enqueueOrderExpiry).toHaveBeenCalledTimes(1);
    expect(queue.enqueueWebhookDelivery).toHaveBeenCalledWith('del-exp-1');

    // Batch sweep handles direct expiry (cooldownUntil <= now) and cooling -> expired transitions
    selectedWebhookUrl = null;
    selectedOrders = [
      makeOrderRow({
        id: 'ord-exp-direct',
        status: 'pending',
        expiresAt: new Date('2026-12-06T09:00:00Z'),
        cooldownUntil: new Date('2026-12-06T10:00:00Z'),
      }),
      makeOrderRow({
        id: 'ord-exp-cooling',
        status: 'cooling',
        expiresAt: new Date('2026-12-06T09:00:00Z'),
        cooldownUntil: new Date('2026-12-06T10:00:00Z'),
      }),
    ];
    const batchRes = await processor.processExpiries(now);
    expect(batchRes).toEqual({ movedToCooling: 0, movedToExpired: 2 });
  });
});
