import { HttpStatus } from '@nestjs/common';
import { ERROR_CODES, PAIRING_CODE_LENGTH, PAIRING_CODE_TTL_MINUTES, pairDeviceSchema } from '@resid/shared';
import { sha256Hex } from '@resid/shared/server';
import { describe, expect, it, vi } from 'vitest';
import type { AppConfigService } from '../../src/common/config/app-config.service';
import type { RedisService } from '../../src/common/redis/redis.service';
import { TenancyService } from '../../src/common/tenancy/tenancy.service';
import type { AdminAuthContext } from '../../src/common/types/auth.types';
import type { AuditService } from '../../src/modules/audit/audit.service';
import type { DevicesRepository } from '../../src/modules/devices/devices.repository';
import { DevicesService } from '../../src/modules/devices/devices.service';

describe('DevicesService pairing contract (8-digit, 10-min TTL, hashed, single-use, shown once)', () => {
  const merchantId = '11111111-1111-4111-8111-111111111111';
  const cardId = '22222222-2222-4222-8222-222222222222';
  const deviceId = '33333333-3333-4333-8333-333333333333';
  const admin: AdminAuthContext = {
    userId: '44444444-4444-4444-8444-444444444444',
    email: 'admin@resid.local',
    memberships: [{ merchantId, role: 'owner' }],
  };

  function makeService(store: {
    device: {
      id: string;
      merchantId: string;
      cardId: string;
      deviceUuid: string | null;
      label: string;
      simLabel: string | null;
      status: 'pending' | 'active' | 'disabled';
      pairingCodeHash: string | null;
      pairingExpiresAt: Date | null;
      lastHeartbeatAt: Date | null;
      appVersion: string | null;
      versionCode: number | null;
      deviceModel: string | null;
      androidVersion: string | null;
      manufacturer: string | null;
      batteryOptimized: boolean | null;
      exactAlarm: boolean | null;
      simCount: number | null;
      lastSmsAt: Date | null;
      battery: number | null;
      network: string | null;
      notifAccess: boolean;
      devOverride: boolean;
      devOverrideCode: string | null;
      createdAt: Date;
      hmacSecretHash: string | null;
    } | null;
  }) {
    const bucketCounts = new Map<string, number>();
    const failCounts = new Map<string, number>();
    const recentEventsMap = new Map<string, unknown[]>();

    const repo = {
      findCardForMerchant: vi.fn(async () => ({ id: cardId })),
      createPending: vi.fn(
        async (params: {
          label: string;
          simLabel: string | null;
          pairingCodeHash: string;
          pairingExpiresAt: Date;
          devOverrideCode: string;
        }) => {
          store.device = {
            id: deviceId,
            merchantId,
            cardId,
            deviceUuid: null,
            label: params.label,
            simLabel: params.simLabel,
            status: 'pending',
            pairingCodeHash: params.pairingCodeHash,
            pairingExpiresAt: params.pairingExpiresAt,
            lastHeartbeatAt: null,
            appVersion: null,
            versionCode: null,
            deviceModel: null,
            androidVersion: null,
            manufacturer: null,
            batteryOptimized: null,
            exactAlarm: null,
            simCount: null,
            lastSmsAt: null,
            battery: null,
            network: null,
            notifAccess: false,
            devOverride: false,
            devOverrideCode: params.devOverrideCode,
            createdAt: new Date(),
            hmacSecretHash: null,
          };
          return store.device;
        },
      ),
      findPaginated: vi.fn(async () => ({
        items: store.device
          ? [{ device: store.device, cardMasked: '6037-99**-****-1234', bankCode: 'melli', merchantName: 'Demo' }]
          : [],
        total: store.device ? 1 : 0,
      })),
      findById: vi.fn(async () => store.device),
      findByIdWithMeta: vi.fn(async () =>
        store.device
          ? {
              device: store.device,
              cardMasked: '6037-99**-****-1234',
              bankCode: 'melli',
              merchantName: 'Demo',
            }
          : null,
      ),
      findByPairingCodeHash: vi.fn(async (codeHash: string) => {
        if (!store.device || store.device.pairingCodeHash !== codeHash) {
          return null;
        }
        return {
          device: store.device,
          merchant: { id: merchantId, status: 'active' as const, settings: {} },
        };
      }),
      findValidPairing: vi.fn(async (codeHash: string, now: Date) => {
        if (
          !store.device ||
          store.device.status !== 'pending' ||
          store.device.pairingCodeHash !== codeHash ||
          !store.device.pairingExpiresAt ||
          store.device.pairingExpiresAt <= now
        ) {
          return null;
        }
        return {
          device: store.device,
          merchant: { id: merchantId, status: 'active' as const, settings: {} },
        };
      }),
      completePairing: vi.fn(
        async (params: {
          pairingCodeHash: string;
          deviceUuid: string;
          hmacSecretHash: string;
          devOverride?: boolean;
          now: Date;
        }) => {
          if (
            !store.device ||
            store.device.status !== 'pending' ||
            store.device.pairingCodeHash !== params.pairingCodeHash ||
            !store.device.pairingExpiresAt ||
            store.device.pairingExpiresAt <= params.now
          ) {
            return null;
          }
          store.device = {
            ...store.device,
            status: 'active',
            deviceUuid: params.deviceUuid,
            hmacSecretHash: params.hmacSecretHash,
            devOverride: params.devOverride ?? false,
            pairingCodeHash: null,
            pairingExpiresAt: null,
            lastHeartbeatAt: params.now,
          };
          return store.device;
        },
      ),
      recordHeartbeat: vi.fn(async (params: { devOverride?: boolean; now: Date }) => {
        if (store.device) {
          store.device = {
            ...store.device,
            ...(params.devOverride !== undefined ? { devOverride: params.devOverride } : {}),
            lastHeartbeatAt: params.now,
          };
        }
      }),
      reissuePairing: vi.fn(
        async (
          _id: string,
          pairingCodeHash: string,
          pairingExpiresAt: Date,
          devOverrideCode: string,
        ) => {
          if (!store.device) return null;
          store.device = {
            ...store.device,
            status: 'pending',
            deviceUuid: null,
            hmacSecretHash: null,
            pairingCodeHash,
            pairingExpiresAt,
            devOverride: false,
            devOverrideCode,
          };
          return store.device;
        },
      ),
      rotateDevOverrideCode: vi.fn(async (_id: string, devOverrideCode: string) => {
        if (!store.device) return null;
        store.device = {
          ...store.device,
          devOverride: false,
          devOverrideCode,
        };
        return store.device;
      }),
      getActiveAllowedPackages: vi.fn(async () => ['com.samanpr.blu']),
    } as unknown as DevicesRepository;

    const config = {
      isSingleTenant: false,
      env: {
        APP_ENCRYPTION_KEY: 'unit-test-encryption-key-32-chars!!',
        TENANCY_MODE: 'multi',
        SINGLE_TENANT_MERCHANT_ID: undefined,
      },
    } as unknown as AppConfigService;

    const redis = {
      getDeviceQueueDepths: vi.fn(async () => new Map()),
      consumeTokenBucket: vi.fn(async (bucketKey: string, limitPerMinute: number) => {
        const next = (bucketCounts.get(bucketKey) ?? 0) + 1;
        bucketCounts.set(bucketKey, next);
        return {
          allowed: next <= limitPerMinute,
          remaining: Math.max(0, limitPerMinute - next),
          retryAfterSeconds: next <= limitPerMinute ? 0 : 60,
        };
      }),
      isPairingLocked: vi.fn(async (scopeKey: string, threshold = 20) => {
        return (failCounts.get(scopeKey) ?? 0) >= threshold;
      }),
      recordPairingFailure: vi.fn(async (scopeKey: string) => {
        const next = (failCounts.get(scopeKey) ?? 0) + 1;
        failCounts.set(scopeKey, next);
        return next;
      }),
      setDeviceQueueDepth: vi.fn(async () => undefined),
      setDeviceRecentEvents: vi.fn(async (id: string, events: unknown[]) => {
        recentEventsMap.set(id, events);
      }),
      appendDeviceHeartbeatEvent: vi.fn(async (id: string, entry: unknown) => {
        const prev = recentEventsMap.get(id) ?? [];
        recentEventsMap.set(id, [entry, ...prev].slice(0, 20));
      }),
      getDeviceRecentEvents: vi.fn(async (id: string) => recentEventsMap.get(id) ?? []),
    } as unknown as RedisService;

    const tenancy = new TenancyService(config, {} as never);
    const audit = { log: vi.fn(async () => undefined) } as unknown as AuditService;

    return {
      service: new DevicesService(repo, config, redis, tenancy, audit),
      repo,
      audit,
      failCounts,
      bucketCounts,
    };
  }

  it('rejects non-8-digit pairing codes in schema validation', () => {
    expect(pairDeviceSchema.safeParse({ pairing_code: '123456', device_uuid: 'dev-001' }).success).toBe(false);
    expect(pairDeviceSchema.safeParse({ pairing_code: '123456789', device_uuid: 'dev-001' }).success).toBe(false);
    expect(pairDeviceSchema.safeParse({ pairing_code: '1234abcd', device_uuid: 'dev-001' }).success).toBe(false);
    expect(pairDeviceSchema.safeParse({ pairing_code: '83920144', device_uuid: 'dev-001' }).success).toBe(true);
  });

  it('generates 8-digit code with 10-min expiry, hashes in storage, shows once, and enforces single-use', async () => {
    const store = { device: null };
    const { service, audit } = makeService(store);

    const before = Date.now();
    const created = await service.createPairing(
      admin,
      merchantId,
      { card_id: cardId, label: 'گوشی صندوق ۱' },
      '127.0.0.1',
    );

    expect(created.pairing_code).toMatch(new RegExp(`^\\d{${PAIRING_CODE_LENGTH}}$`));
    expect(created.pairing_expires_at).not.toBeNull();
    const expiresMs = new Date(created.pairing_expires_at ?? '').getTime() - before;
    expect(expiresMs).toBeGreaterThanOrEqual((PAIRING_CODE_TTL_MINUTES - 0.1) * 60_000);
    expect(expiresMs).toBeLessThanOrEqual((PAIRING_CODE_TTL_MINUTES + 0.1) * 60_000);

    // Stored hash is sha256(code), never plaintext; audit log also omits plaintext
    expect(store.device).not.toBeNull();
    expect((store.device as unknown as { pairingCodeHash: string }).pairingCodeHash).toBe(
      sha256Hex(created.pairing_code),
    );
    const auditCall = vi.mocked(audit.log).mock.calls[0]?.[0];
    expect(JSON.stringify(auditCall)).not.toContain(created.pairing_code);

    // Admin listing NEVER returns plaintext pairing_code
    const listed = await service.list(admin, { page: 1, limit: 25 });
    expect(listed.items[0]?.has_active_pairing_code).toBe(true);
    expect('pairing_code' in (listed.items[0] ?? {})).toBe(false);

    // Single-use pairing succeeds once
    const paired = await service.pair({
      pairing_code: created.pairing_code,
      device_uuid: 'real-phone-001',
    });
    expect(paired.device_id).toBe(deviceId);
    expect(paired.device_secret).toMatch(/^rds_/);

    // Replay of same pairing code fails
    await expect(
      service.pair({
        pairing_code: created.pairing_code,
        device_uuid: 'real-phone-002',
      }),
    ).rejects.toMatchObject({
      status: HttpStatus.UNAUTHORIZED,
      code: ERROR_CODES.PAIRING_CODE_UNKNOWN,
    });
  });

  it('rejects expired pairing code with PAIRING_CODE_EXPIRED and supports re-pair once', async () => {
    const store = { device: null };
    const { service } = makeService(store);

    const created = await service.createPairing(
      admin,
      merchantId,
      { card_id: cardId, label: 'گوشی صندوق ۲' },
      '127.0.0.1',
    );
    (store.device as unknown as { pairingExpiresAt: Date }).pairingExpiresAt = new Date(
      Date.now() - 1000,
    );

    await expect(
      service.pair({ pairing_code: created.pairing_code, device_uuid: 'real-phone-003' }),
    ).rejects.toMatchObject({
      status: HttpStatus.UNAUTHORIZED,
      code: ERROR_CODES.PAIRING_CODE_EXPIRED,
    });

    const reIssued = await service.rePair(admin, deviceId, '127.0.0.1');
    expect(reIssued.pairing_code).toMatch(/^\d{8}$/);
    expect(reIssued.pairing_code).not.toBe(created.pairing_code);
  });

  it('marks devices stale > 2m and offline > 5m (E1)', async () => {
    const store: Parameters<typeof makeService>[0] = { device: null };
    const { service } = makeService(store);

    await service.createPairing(admin, merchantId, { card_id: cardId, label: 'Health Phone' }, '127.0.0.1');
    if (!store.device) throw new Error('expected device');
    store.device = {
      ...store.device,
      status: 'active',
      hmacSecretHash: 'sealed',
      lastHeartbeatAt: new Date(Date.now() - 90_000),
    };
    expect((await service.list(admin, { page: 1, limit: 25 })).items[0]?.health_status).toBe('online');

    store.device.lastHeartbeatAt = new Date(Date.now() - 150_000);
    expect((await service.list(admin, { page: 1, limit: 25 })).items[0]?.health_status).toBe('stale');

    store.device.lastHeartbeatAt = new Date(Date.now() - 320_000);
    expect((await service.list(admin, { page: 1, limit: 25 })).items[0]?.health_status).toBe('offline');
  });

  it('enforces pairing brute-force rate limit (5/min) and merchant lockout (20 failures/hr) (E3/E4)', async () => {
    const store = { device: null };
    const { service, failCounts } = makeService(store);

    // 5 attempts per minute allowed from one IP, 6th triggers RATE_LIMITED
    for (let i = 0; i < 5; i += 1) {
      await expect(
        service.pair({ pairing_code: '00000000', device_uuid: 'att-phone' }, '10.0.0.5'),
      ).rejects.toMatchObject({
        status: HttpStatus.UNAUTHORIZED,
        code: ERROR_CODES.PAIRING_CODE_UNKNOWN,
      });
    }

    await expect(
      service.pair({ pairing_code: '00000000', device_uuid: 'att-phone' }, '10.0.0.5'),
    ).rejects.toMatchObject({
      status: HttpStatus.TOO_MANY_REQUESTS,
      code: ERROR_CODES.RATE_LIMITED,
    });

    // Across simulated time windows (clear rate bucket only, preserve 1h failure count),
    // 20 wrong pairing attempts for one merchant triggers PAIRING_LOCKED on attempt 21
    const lockedStore = { device: null };
    const lockedCtx = makeService(lockedStore);
    for (let i = 0; i < 20; i += 1) {
      lockedCtx.bucketCounts.clear();
      await expect(
        lockedCtx.service.pair(
          { pairing_code: '99999999', device_uuid: 'att-phone', merchant_id: merchantId },
          `10.1.0.${i + 1}`,
        ),
      ).rejects.toMatchObject({
        status: HttpStatus.UNAUTHORIZED,
        code: ERROR_CODES.PAIRING_CODE_UNKNOWN,
      });
    }
    lockedCtx.bucketCounts.clear();
    await expect(
      lockedCtx.service.pair(
        { pairing_code: '99999999', device_uuid: 'att-phone', merchant_id: merchantId },
        '10.2.0.1',
      ),
    ).rejects.toMatchObject({
      status: HttpStatus.TOO_MANY_REQUESTS,
      code: ERROR_CODES.PAIRING_LOCKED,
    });
    expect(failCounts.get('ip:10.0.0.5')).toBe(5);
  });

  it('validates 32-char dev_override_code and flags dev_override on pairing (A2)', async () => {
    const store: Parameters<typeof makeService>[0] = { device: null };
    const { service } = makeService(store);

    const created = await service.createPairing(
      admin,
      merchantId,
      { card_id: cardId, label: 'Owner Test Phone' },
      '127.0.0.1',
    );
    expect(created.dev_override).toBe(false);
    expect(created.dev_override_code).toMatch(/^[a-f0-9]{32}$/);

    await expect(
      service.pair({
        pairing_code: created.pairing_code,
        device_uuid: 'owner-phone-1',
        dev_override: true,
        dev_override_code: '0'.repeat(32),
      }),
    ).rejects.toMatchObject({
      status: HttpStatus.FORBIDDEN,
      code: ERROR_CODES.INVALID_DEV_OVERRIDE_CODE,
    });

    const paired = await service.pair({
      pairing_code: created.pairing_code,
      device_uuid: 'owner-phone-1',
      dev_override: true,
      dev_override_code: created.dev_override_code ?? '',
    });
    expect(paired.dev_override).toBe(true);
    expect(store.device?.devOverride).toBe(true);
  });
});
