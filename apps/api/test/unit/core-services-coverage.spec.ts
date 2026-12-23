import { HttpStatus } from '@nestjs/common';
import {
  addRial,
  bigIntRialToSafeNumber,
  computeCodeMax,
  createOrderSchema,
  ERROR_CODES,
  MAX_ORDER_AMOUNT_RIAL,
  toRial,
} from '@resid/shared';
import { hashPassword, sealSecret } from '@resid/shared/server';
import { describe, expect, it, vi } from 'vitest';
import type { AppConfigService } from '../../src/common/config/app-config.service';
import { AppProblemException } from '../../src/common/errors/problem.exception';
import type { MetricsService } from '../../src/common/metrics/metrics.service';
import type { RedisService } from '../../src/common/redis/redis.service';
import type { TenancyService } from '../../src/common/tenancy/tenancy.service';
import type { AdminAuthContext, DeviceAuthContext, MerchantAuthContext } from '../../src/common/types/auth.types';
import type { AuditService } from '../../src/modules/audit/audit.service';
import type { AuthRepository } from '../../src/modules/auth/auth.repository';
import { AuthService } from '../../src/modules/auth/auth.service';
import { generateTotpCode, generateTotpSecret } from '../../src/modules/auth/totp.util';
import type { BankPatternsService } from '../../src/modules/bank-patterns/bank-patterns.service';
import type { DevicesRepository } from '../../src/modules/devices/devices.repository';
import { DevicesService } from '../../src/modules/devices/devices.service';
import type { DbTx, IngestRepository } from '../../src/modules/ingest/ingest.repository';
import { IngestService } from '../../src/modules/ingest/ingest.service';
import type { OrdersRepository } from '../../src/modules/orders/orders.repository';
import { OrdersService } from '../../src/modules/orders/orders.service';
import type { UnmatchedRepository } from '../../src/modules/unmatched/unmatched.repository';
import { UnmatchedService } from '../../src/modules/unmatched/unmatched.service';
import { OrderEffectsService } from '../../src/worker/order-effects.service';
import type { QueueService } from '../../src/worker/queue.service';

const MASTER_KEY = 'unit-test-master-encryption-key-32bytes!!';

function makeAdminCtx(): AdminAuthContext {
  return {
    userId: 'admin-1',
    email: 'admin@resid.local',
    mustChangePassword: false,
    totpEnabled: true,
    memberships: [{ merchantId: 'merch-1', role: 'owner' }],
  };
}

function makeMerchantCtx(): MerchantAuthContext {
  return {
    merchantId: 'merch-1',
    apiKeyId: 'key-1',
    keyId: 'rds_live_test_1',
    scopes: ['orders:read', 'orders:write'],
    settings: {
      orderTtlMinutes: 30,
      cooldownMinutes: 60,
      allowedNotificationPackages: ['ir.bank.test'],
    },
  };
}

function makeOrderEntity(overrides: Partial<{
  id: string;
  status: 'pending' | 'paid' | 'expired' | 'cooling' | 'cancelled';
  paidAt: Date | null;
  matchedInboundId: string | null;
}> = {}) {
  const now = new Date('2026-12-06T10:00:00Z');
  return {
    id: overrides.id ?? 'ord-1',
    merchantId: 'merch-1',
    cardId: 'card-1',
    merchantOrderRef: 'ORD-100',
    baseAmountRial: 100000n,
    code: 42,
    totalAmountRial: 100042n,
    status: overrides.status ?? 'pending',
    reservedAt: now,
    expiresAt: new Date(now.getTime() + 1_800_000),
    cooldownUntil: new Date(now.getTime() + 5_400_000),
    paidAt: overrides.paidAt ?? null,
    matchedInboundId: overrides.matchedInboundId ?? null,
    metadata: {},
    createdAt: now,
    updatedAt: now,
  };
}

function makeDeviceEntity(overrides: Partial<{
  status: 'pending' | 'active' | 'disabled';
  hmacSecretHash: string | null;
  devOverrideCode: string | null;
}> = {}) {
  const now = new Date('2026-12-06T10:00:00Z');
  return {
    id: 'dev-1',
    merchantId: 'merch-1',
    cardId: 'card-1',
    deviceUuid: 'android-uuid-1',
    label: 'Cashier Phone',
    simLabel: 'MCI',
    hmacSecretHash: overrides.hmacSecretHash === undefined ? 'sealed' : overrides.hmacSecretHash,
    pairingCodeHash: null,
    pairingExpiresAt: null,
    status: overrides.status ?? 'active',
    battery: 90,
    network: 'wifi',
    notifAccess: true,
    batteryOptimized: false,
    exactAlarm: true,
    appVersion: '1.0.2',
    versionCode: 2,
    deviceModel: 'Pixel 7',
    androidVersion: '14',
    manufacturer: 'Google',
    simCount: 1,
    lastSmsAt: now,
    lastHeartbeatAt: now,
    devOverride: false,
    devOverrideCode: overrides.devOverrideCode ?? 'a'.repeat(32),
    createdAt: now,
    updatedAt: now,
  };
}

describe('Core Services Coverage & D4 Money Guardrails', () => {
  it('enforces D4 MAX_ORDER_AMOUNT_RIAL, non-positive checks, branded Rial math, and OrdersService lifecycle', async () => {
    expect(MAX_ORDER_AMOUNT_RIAL).toBe(2_000_000_000);
    expect(createOrderSchema.safeParse({ merchant_order_ref: 'A', base_amount_rial: MAX_ORDER_AMOUNT_RIAL }).success).toBe(true);
    expect(createOrderSchema.safeParse({ merchant_order_ref: 'A', base_amount_rial: MAX_ORDER_AMOUNT_RIAL + 1 }).success).toBe(false);
    expect(createOrderSchema.safeParse({ merchant_order_ref: 'A', base_amount_rial: 0 }).success).toBe(false);
    expect(createOrderSchema.safeParse({ merchant_order_ref: 'A', base_amount_rial: -100 }).success).toBe(false);
    expect(createOrderSchema.safeParse({ merchant_order_ref: 'A', base_amount_rial: 100.5 }).success).toBe(false);
    expect(() => toRial(-1)).toThrow(RangeError);
    expect(() => computeCodeMax(0n)).toThrow(RangeError);
    expect(() => bigIntRialToSafeNumber(BigInt(Number.MAX_SAFE_INTEGER) + 1n)).toThrow(RangeError);
    expect(addRial(toRial(10_000n), toRial(45n))).toBe(10_045n);

    const idemCache = new Map<string, string>();
    const orderPending = makeOrderEntity({ id: 'ord-1', status: 'pending' });
    const orderPaid = makeOrderEntity({ id: 'ord-paid', status: 'paid', paidAt: new Date(), matchedInboundId: 'inb-1' });
    const orderCancelled = makeOrderEntity({ id: 'ord-canc', status: 'cancelled' });
    const orderCooling = makeOrderEntity({ id: 'ord-cool', status: 'cooling' });
    let activeCard: { id: string; cardNumberMasked: string } | null = { id: 'card-1', cardNumberMasked: '6037-99**-****-1234' };
    let dupRefOrder: ReturnType<typeof makeOrderEntity> | null = null;
    let cancelResult: ReturnType<typeof makeOrderEntity> | null = orderCancelled;
    let lookupOrder = orderPaid;

    const repo = {
      findActiveCard: vi.fn(async () => activeCard),
      findPayableCards: vi.fn(async () => (activeCard ? [activeCard] : [])),
      findByMerchantRef: vi.fn(async () => dupRefOrder),
      tryInsertReservation: vi.fn(async () => orderPending),
      findByIdScoped: vi.fn(async (id: string) =>
        id === 'missing'
          ? null
          : {
              order: id === 'ord-canc' ? orderCancelled : id === 'ord-cool' ? orderCooling : lookupOrder,
              cardMasked: '6037-99**-****-1234',
              bankCode: 'melli',
              sheba: 'IR0000',
              ownerName: 'Shop',
            },
      ),
      findTimelineArtifacts: vi.fn(async () => ({
        inbounds: [
          {
            id: 'inb-1',
            source: 'sms',
            sender: 'BankMelli',
            packageName: null,
            body: 'واریز ۱۰۰٬۰۴۲',
            bankTs: new Date(),
            receivedAt: new Date(),
            parsed: null,
            matchStatus: 'matched',
          },
        ],
        deliveries: [
          {
            id: 'del-1',
            event: 'order.paid',
            status: 'sent',
            attempts: 1,
            responseCode: 200,
            lastError: null,
            sentAt: new Date(),
            createdAt: new Date(),
          },
        ],
      })),
      cancelIfPending: vi.fn(async () => cancelResult),
      findMerchantPlanFeeAndBounds: vi.fn(async () => null),
      findPaginated: vi.fn(async () => ({
        items: [{ order: orderPending, cardMasked: '6037-99**-****-1234', bankCode: 'melli' }],
        total: 1,
      })),
      getSummary: vi.fn(async () => ({
        todayPaidTotalRial: 100042,
        todayPaidCount: 1,
        paidTotalRial: 100042,
        paidCount: 1,
        matchRatePct: 100,
        pendingCount: 0,
        unmatchedCount: 0,
        failedWebhooksCount: 0,
        onlineDevicesCount: 1,
        totalDevicesCount: 1,
        revenueSeries30d: [],
        unmatchedSeries14d: [],
        recentActivity: [],
      })),
    } as unknown as OrdersRepository;

    const redis = {
      getIdempotency: vi.fn(async (_m: string, k: string) => idemCache.get(k) ?? null),
      setIdempotency: vi.fn(async (_m: string, k: string, v: string) => {
        idemCache.set(k, v);
      }),
    } as unknown as RedisService;

    const queue = { enqueueOrderExpiry: vi.fn(async () => undefined) } as unknown as QueueService;
    const metrics = { incCounter: vi.fn() } as unknown as MetricsService;
    const effects = new OrderEffectsService(queue, metrics);
    const tenancy = {
      isSingleTenant: false,
      getSingleTenantMerchantId: vi.fn(async () => 'merch-1'),
      resolveMerchantScope: vi.fn(async (req?: string) => req),
    } as unknown as TenancyService;
    const audit = { log: vi.fn(async () => undefined) } as unknown as AuditService;

    const service = new OrdersService(repo, redis, effects, tenancy, audit);
    const merchant = makeMerchantCtx();
    const admin = makeAdminCtx();

    // Missing card
    activeCard = null;
    await expect(
      service.reserveOrder(merchant, { merchant_order_ref: 'R1', base_amount_rial: 100000 }),
    ).rejects.toMatchObject({ status: HttpStatus.NOT_FOUND });

    // Duplicate ref pre-check
    activeCard = { id: 'card-1', cardNumberMasked: '6037-99**-****-1234' };
    dupRefOrder = orderPending;
    await expect(
      service.reserveOrder(merchant, { merchant_order_ref: 'R1', base_amount_rial: 100000 }),
    ).rejects.toMatchObject({ status: HttpStatus.CONFLICT, code: ERROR_CODES.DUPLICATE_ORDER_REF });
    dupRefOrder = null;

    // DB unique constraint wrapped via cause
    (repo.tryInsertReservation as ReturnType<typeof vi.fn>).mockRejectedValueOnce({
      cause: { code: '23505', constraint: 'orders_merchant_id_merchant_order_ref_key' },
    });
    await expect(
      service.reserveOrder(merchant, { merchant_order_ref: 'R2', base_amount_rial: 100000 }),
    ).rejects.toMatchObject({ code: ERROR_CODES.DUPLICATE_ORDER_REF });

    // Happy idempotent reserve, hit, and payload conflict
    const first = await service.reserveOrder(
      merchant,
      { merchant_order_ref: 'R3', base_amount_rial: 100000 },
      'idem-1',
    );
    const replaySame = await service.reserveOrder(
      merchant,
      { merchant_order_ref: 'R3', base_amount_rial: 100000 },
      'idem-1',
    );
    expect(replaySame).toEqual(first);
    await expect(
      service.reserveOrder(merchant, { merchant_order_ref: 'R3', base_amount_rial: 120000 }, 'idem-1'),
    ).rejects.toMatchObject({ status: HttpStatus.CONFLICT });

    // Details & timelines across paid / cancelled / cooling / missing
    await expect(service.getOrderDetail(['merch-1'], 'missing')).rejects.toMatchObject({ status: HttpStatus.NOT_FOUND });
    expect((await service.getAdminOrderDetail(admin, 'ord-paid')).timeline.some((t) => t.type === 'order.paid')).toBe(true);
    expect((await service.getOrderDetail(['merch-1'], 'ord-canc')).timeline.some((t) => t.type === 'order.cancelled')).toBe(true);
    expect((await service.getOrderDetail(['merch-1'], 'ord-cool')).timeline.some((t) => t.type === 'order.cooling')).toBe(true);

    // Merchant & admin cancel (success, 404, 409)
    await expect(service.cancelOrder(merchant, 'missing')).rejects.toMatchObject({ status: HttpStatus.NOT_FOUND });
    expect((await service.cancelOrder(merchant, 'ord-1')).status).toBe('cancelled');
    cancelResult = null;
    await expect(service.cancelOrder(merchant, 'ord-1')).rejects.toMatchObject({ status: HttpStatus.CONFLICT });
    await expect(service.cancelAdminOrder(admin, 'missing', '127.0.0.1')).rejects.toMatchObject({ status: HttpStatus.NOT_FOUND });
    await expect(service.cancelAdminOrder(admin, 'ord-1', '127.0.0.1')).rejects.toMatchObject({ status: HttpStatus.CONFLICT });
    cancelResult = orderCancelled;
    lookupOrder = orderPending;
    expect((await service.cancelAdminOrder(admin, 'ord-1', '127.0.0.1')).status).toBe('cancelled');

    const listed = await service.listAdminOrders(admin, { page: 1, limit: 25, merchant_id: 'merch-1' });
    expect(listed.total).toBe(1);
    const summary = await service.getDashboardSummary(admin, 'merch-1');
    expect(summary.paid_count).toBe(1);
  });

  it('covers IngestService admin diagnostics, Fix-It replay branches, and concurrent 409 guards', async () => {
    const now = new Date('2026-12-06T10:00:00Z');
    const inboundRow = {
      id: 'inb-1',
      merchantId: 'merch-1',
      deviceId: 'dev-1',
      cardId: 'card-1',
      source: 'sms' as const,
      dedupeHash: 'hash-1',
      sender: 'BankMelli',
      packageName: null,
      body: 'واریز ۱۰۰٬۰۴۲ ریال',
      bankTs: now,
      receivedAt: now,
      parsed: { bankCode: 'melli', patternId: 'p1', patternVersion: 1, amountRial: 100042, rawAmountText: '100042', amountUnit: 'rial' as const },
      matchStatus: 'unmatched' as 'matched' | 'unmatched' | 'invalid',
      matchedOrderId: null as string | null,
      failureReason: 'NO_MATCHING_PENDING_ORDER',
      createdAt: now,
      updatedAt: now,
    };

    let lockedInbound: typeof inboundRow | null = inboundRow;
    let markOrderPaidReturn: { id: string } | null = { id: 'ord-1' };
    let parseRes: Awaited<ReturnType<BankPatternsService['parseInbound']>> = {
      ok: true,
      parsed: { bankCode: 'melli', patternId: 'p1', patternVersion: 1, amountRial: 100042, rawAmountText: '100042', amountUnit: 'rial' },
    };
    let candidates: Array<ReturnType<typeof makeOrderEntity>> = [makeOrderEntity()];

    const repo = {
      runInTransaction: vi.fn(async (cb: (tx: DbTx) => Promise<unknown>) => cb({} as DbTx)),
      tryInsertNewInbound: vi.fn(async () => null),
      findByDedupeHash: vi.fn(async () => null),
      lockDepositKey: vi.fn(async () => undefined),
      lockDepositKeys: vi.fn(async () => undefined),
      findMerchantCards: vi.fn(async () => []),
      // One shop on this phone, as before.
      findDeviceMerchantIds: vi.fn(async (_tx: unknown, _deviceId: string, home: string) => [home]),
      findCardsOfMerchants: vi.fn(async () => []),
      findCardMerchantId: vi.fn(async () => null),
      findMatchedDeposits: vi.fn(async () => []),
      findOrdersForExplanation: vi.fn(async () => []),
      lockInboundById: vi.fn(async () => lockedInbound),
      findCardBankCode: vi.fn(async () => 'melli'),
      lockCandidateOrders: vi.fn(async () => candidates),
      markOrderPaid: vi.fn(async () => markOrderPaidReturn),
      updateInboundStatus: vi.fn(async () => undefined),
      findMerchantWebhookUrl: vi.fn(async () => 'https://shop.test/hook'),
      findAutoConfirmLimits: vi.fn(async () => ({ planLimit: null, settings: {} })),
      insertPaidReviewAlertInTx: vi.fn(async () => undefined),
      createWebhookDelivery: vi.fn(async () => ({ id: 'del-9' })),
      findPaginated: vi.fn(async () => ({ items: [inboundRow], total: 1 })),
      findById: vi.fn(async (id: string) => (id === 'missing' ? null : inboundRow)),
      findDeviceMerchantId: vi.fn(async () => 'merch-1'),
      findPendingOrdersOnCardsOf: vi.fn(async () => [
        { order: makeOrderEntity(), cardMasked: '6037-99**-****-1234', bankCode: 'melli' },
      ]),
    } as unknown as IngestRepository;

    const bankPatterns = {
      parseInbound: vi.fn(async () => parseRes),
      detectBankHintFromBody: vi.fn(() => ({ bank_code: 'melli', bank_name_fa: 'ملی', confidence: 'high' })),
      findPatternsForBank: vi.fn(async () => []),
      getBankCatalogSummary: vi.fn(() => []),
    } as unknown as BankPatternsService;

    const queue = {
      enqueueWebhookDelivery: vi.fn(async () => undefined),
      enqueueAdminNotification: vi.fn(async () => undefined),
    } as unknown as QueueService;
    const metrics = { incCounter: vi.fn(), observeHistogram: vi.fn() } as unknown as MetricsService;
    const effects = new OrderEffectsService(queue, metrics);
    const tenancy = { resolveMerchantScope: vi.fn(async (m?: string) => m) } as unknown as TenancyService;
    const audit = { log: vi.fn(async () => undefined) } as unknown as AuditService;

    const config = { env: { MATCH_WINDOW_GRACE_MINUTES: 5 } } as unknown as import('../../src/common/config/app-config.service').AppConfigService;
    const service = new IngestService(repo, bankPatterns, effects, tenancy, audit, config);
    const admin = makeAdminCtx();
    const device: DeviceAuthContext = {
      deviceId: 'dev-1',
      deviceUuid: 'uuid-1',
      merchantId: 'merch-1',
      cardId: 'card-1',
      cardBankCode: 'melli',
      cardLast4: '1234',
      settings: { allowedNotificationPackages: [] },
    };

    await expect(
      service.ingestMessage(device, { source: 'sms', sender: 'BankMelli', body: 'test', bank_ts: now.toISOString() }),
    ).rejects.toThrow('Dedupe conflict occurred');

    expect((await service.listAdminInbound(admin, { page: 1, limit: 25 })).total).toBe(1);
    await expect(service.getRawInbound(admin, 'missing', '127.0.0.1')).rejects.toMatchObject({ status: HttpStatus.NOT_FOUND });
    expect((await service.getRawInbound(admin, 'inb-1', '127.0.0.1')).id).toBe('inb-1');
    await expect(service.getFixContext(admin, 'missing')).rejects.toMatchObject({ status: HttpStatus.NOT_FOUND });
    expect((await service.getFixContext(admin, 'inb-1')).pending_orders[0]?.amount_diff_rial).toBe(0);

    lockedInbound = null;
    await expect(service.replayInbound(admin, 'missing', '127.0.0.1')).rejects.toMatchObject({ status: HttpStatus.NOT_FOUND });

    lockedInbound = { ...inboundRow, matchStatus: 'matched', matchedOrderId: 'ord-1' };
    expect((await service.replayInbound(admin, 'inb-1', '127.0.0.1')).already_matched).toBe(true);

    lockedInbound = { ...inboundRow, matchStatus: 'unmatched', matchedOrderId: null };
    parseRes = { ok: false, reason: 'NO_PATTERN' };
    expect((await service.replayInbound(admin, 'inb-1', '127.0.0.1')).match_status).toBe('invalid');

    parseRes = { ok: true, parsed: { bankCode: 'melli', patternId: 'p1', patternVersion: 1, amountRial: 100042, rawAmountText: '100042', amountUnit: 'rial' } };
    candidates = [];
    expect((await service.replayInbound(admin, 'inb-1', '127.0.0.1')).match_status).toBe('unmatched');

    candidates = [makeOrderEntity()];
    markOrderPaidReturn = null;
    await expect(service.replayInbound(admin, 'inb-1', '127.0.0.1')).rejects.toMatchObject({ status: HttpStatus.CONFLICT });

    markOrderPaidReturn = { id: 'ord-1' };
    const matchedReplay = await service.replayInbound(admin, 'inb-1', '127.0.0.1');
    expect(matchedReplay.match_status).toBe('matched');
    expect(queue.enqueueWebhookDelivery).toHaveBeenCalledWith('del-9');
  });

  it('covers DevicesService full admin + device lifecycle (pairing, heartbeat, rotate secret, override, diagnostics)', async () => {
    const devRow = makeDeviceEntity();
    let findDev: ReturnType<typeof makeDeviceEntity> | null = devRow;
    let cardFound: { id: string } | null = { id: 'card-1' };

    const repo = {
      getActiveAllowedPackages: vi.fn(async () => []),
      findPaginated: vi.fn(async () => ({
        items: [{ device: devRow, cardMasked: '6037-99**-****-1234', bankCode: 'melli', merchantName: 'Shop' }],
        total: 1,
      })),
      findCardForMerchant: vi.fn(async () => cardFound),
      createPending: vi.fn(async () => makeDeviceEntity({ status: 'pending', hmacSecretHash: null })),
      findById: vi.fn(async () => findDev),
      findByIdWithMeta: vi.fn(async () =>
        findDev ? { device: findDev, cardMasked: '6037-99**-****-1234', bankCode: 'melli', merchantName: 'Shop' } : null,
      ),
      recordHeartbeat: vi.fn(async () => undefined),
      rotateHmacSecret: vi.fn(async () => undefined),
      rotateDevOverrideCode: vi.fn(async () => devRow),
      setStatus: vi.fn(async (_id: string, status: 'pending' | 'active' | 'disabled') => ({ ...devRow, status })),
      reissuePairing: vi.fn(async () => makeDeviceEntity({ status: 'pending', hmacSecretHash: null })),
    } as unknown as DevicesRepository;

    const config = { env: { APP_ENCRYPTION_KEY: MASTER_KEY }, previousEncryptionKeys: [] } as unknown as AppConfigService;
    const redis = {
      getDeviceQueueDepths: vi.fn(async () => new Map([['dev-1', 3]])),
      getDeviceRecentEvents: vi.fn(async () => []),
      setDeviceQueueDepth: vi.fn(async () => undefined),
      setDeviceRecentEvents: vi.fn(async () => undefined),
      appendDeviceHeartbeatEvent: vi.fn(async () => undefined),
    } as unknown as RedisService;
    const tenancy = { resolveMerchantScope: vi.fn(async (m?: string) => m) } as unknown as TenancyService;
    const audit = { log: vi.fn(async () => undefined) } as unknown as AuditService;

    const service = new DevicesService(repo, config, redis, tenancy, audit);
    const admin = makeAdminCtx();
    const deviceCtx: DeviceAuthContext = {
      deviceId: 'dev-1',
      deviceUuid: 'uuid-1',
      merchantId: 'merch-1',
      cardId: 'card-1',
      cardBankCode: 'melli',
      cardLast4: '1234',
      settings: { allowedNotificationPackages: [] },
    };

    expect((await service.list(admin, { page: 1, limit: 25 })).total).toBe(1);

    cardFound = null;
    await expect(
      service.createPairing(admin, 'merch-1', { card_id: 'card-1', label: 'P' }, '127.0.0.1'),
    ).rejects.toMatchObject({ status: HttpStatus.NOT_FOUND });

    cardFound = { id: 'card-1' };
    const paired = await service.createPairing(admin, 'merch-1', { card_id: 'card-1', label: 'P' }, '127.0.0.1');
    expect(paired.pairing_code).toMatch(/^\d{8}$/);

    // Heartbeat dev_override checks
    await expect(
      service.heartbeat(deviceCtx, { battery: 95, network: 'wifi', notif_access: true, app_version: '1.0.2', version_code: 2, dev_override: true, dev_override_code: 'b'.repeat(32) }),
    ).rejects.toMatchObject({ code: ERROR_CODES.INVALID_DEV_OVERRIDE_CODE });

    const hb = await service.heartbeat(deviceCtx, {
      battery: 95,
      network: 'wifi',
      notif_access: false,
      app_version: '1.0.2',
      version_code: 2,
      queue_depth: 2,
      last_sms_at: '2026-12-06T10:00:00.000Z',
    });
    expect(hb.ok).toBe(true);

    // Recent events + explicit dev_override=false + DB allowed packages branch
    (repo.getActiveAllowedPackages as ReturnType<typeof vi.fn>).mockResolvedValueOnce(['ir.bank.melli']);
    const hbWithEvents = await service.heartbeat(deviceCtx, {
      battery: 88,
      network: 'lte',
      notif_access: true,
      app_version: '1.0.2',
      version_code: 2,
      last_sms_at: null,
      dev_override: false,
      recent_events: [
        { ts: '2026-12-06T10:01:00Z', level: 'INFO', category: 'SMS', message: 'relayed', detail: null },
      ],
    });
    expect(hbWithEvents.allowed_packages).toEqual(['ir.bank.melli']);

    // Unpaired device active status fallback -> pending, createPending null throw, csv export
    expect(await service.list(admin, { page: 1, limit: 25, export: 'csv' })).toBeTruthy();
    findDev = makeDeviceEntity({ status: 'pending', hmacSecretHash: null });
    expect((await service.setStatus(admin, 'dev-1', 'active', '127.0.0.1')).status).toBe('pending');
    (repo.createPending as ReturnType<typeof vi.fn>).mockResolvedValueOnce(null);
    await expect(
      service.createPairing(admin, 'merch-1', { card_id: 'card-1', label: 'P' }, '127.0.0.1'),
    ).rejects.toThrow('Failed to create device pairing');
    findDev = devRow;

    const rotated = await service.rotateDeviceSecret(deviceCtx, '127.0.0.1');
    expect(rotated.device_secret.startsWith('rds_')).toBe(true);
    expect((await service.getConfig(deviceCtx)).allowed_packages.length).toBeGreaterThan(0);

    const diag = await service.getDiagnosticBundle(admin, 'dev-1');
    expect(diag.telemetry.queue_depth).toBe(3);

    expect((await service.rotateDevOverrideCode(admin, 'dev-1', '127.0.0.1')).dev_override).toBe(false);
    expect((await service.setStatus(admin, 'dev-1', 'disabled', '127.0.0.1')).status).toBe('disabled');
    expect((await service.rePair(admin, 'dev-1', '127.0.0.1')).pairing_code).toMatch(/^\d{8}$/);

    findDev = null;
    await expect(service.getDiagnosticBundle(admin, 'missing')).rejects.toMatchObject({ status: HttpStatus.NOT_FOUND });
    await expect(service.setStatus(admin, 'missing', 'active', '127.0.0.1')).rejects.toMatchObject({ status: HttpStatus.NOT_FOUND });
  });

  it('covers AuthService getMe, changePassword, TOTP setup/enable/login, lockout, and logout', async () => {
    const rawTotp = generateTotpSecret();
    const sealedTotp = sealSecret(rawTotp, MASTER_KEY);
    const kv = new Map<string, string>();
    const failMap = new Map<string, number>();
    const familyMap = new Map<string, string>();

    let userRow: {
      id: string;
      email: string;
      passwordHash: string;
      totpSecret: string | null;
      status: 'active' | 'disabled';
      mustChangePassword: boolean;
      totpRequired: boolean;
    } | null = {
      id: 'user-1',
      email: 'admin@resid.local',
      passwordHash: hashPassword('StrongPass123!'),
      totpSecret: null,
      status: 'active',
      mustChangePassword: true,
      totpRequired: true,
    };

    const repo = {
      findUserByEmail: vi.fn(async () => userRow),
      findUserById: vi.fn(async () => userRow),
      findMembershipsByUserId: vi.fn(async () => [{ merchantId: 'merch-1', role: 'owner' }]),
      updatePasswordAndClearMustChange: vi.fn(async (_id: string, newHash: string) => {
        if (userRow) {
          userRow.passwordHash = newHash;
          userRow.mustChangePassword = false;
        }
      }),
      setTotpSecret: vi.fn(async (_id: string, s: string) => {
        if (userRow) userRow.totpSecret = s;
      }),
    } as unknown as AuthRepository;

    const config = {
      env: {
        JWT_SECRET: 'jwt-secret-test-32bytes-minimum-len',
        JWT_REFRESH_SECRET: 'jwt-refresh-secret-test-32bytes-min',
        APP_ENCRYPTION_KEY: MASTER_KEY,
        TENANCY_MODE: 'multi',
      },
      previousEncryptionKeys: [],
    } as unknown as AppConfigService;

    const redis = {
      client: {
        status: 'ready',
        set: vi.fn(async (k: string, v: string) => {
          kv.set(k, v);
          return 'OK';
        }),
        get: vi.fn(async (k: string) => kv.get(k) ?? null),
        del: vi.fn(async (k: string) => {
          kv.delete(k);
          return 1;
        }),
      },
      consumeTokenBucket: vi.fn(async () => ({ allowed: true, remaining: 10, retryAfterSeconds: 60 })),
      getFailureCount: vi.fn(async (s: string, k: string) => failMap.get(`${s}:${k}`) ?? 0),
      incrementFailureCounter: vi.fn(async (s: string, k: string) => {
        const next = (failMap.get(`${s}:${k}`) ?? 0) + 1;
        failMap.set(`${s}:${k}`, next);
        return next;
      }),
      clearFailureCounter: vi.fn(async (s: string, k: string) => {
        failMap.delete(`${s}:${k}`);
      }),
      createRefreshFamily: vi.fn(async (fid: string, jti: string) => familyMap.set(fid, jti)),
      revokeRefreshFamily: vi.fn(async (fid: string) => familyMap.delete(fid)),
    } as unknown as RedisService;

    const audit = { log: vi.fn(async () => undefined) } as unknown as AuditService;
    const service = new AuthService(repo, config, redis, audit);

    expect((await service.getMe('user-1')).requires_security_setup).toBe(true);

    // Change password branches
    await expect(
      service.changePassword('user-1', { current_password: 'WrongPassword1!', new_password: 'NewPassword123!' }, '127.0.0.1'),
    ).rejects.toMatchObject({ status: HttpStatus.UNAUTHORIZED });
    await expect(
      service.changePassword('user-1', { current_password: 'StrongPass123!', new_password: 'StrongPass123!' }, '127.0.0.1'),
    ).rejects.toMatchObject({ status: HttpStatus.BAD_REQUEST });
    const changed = await service.changePassword(
      'user-1',
      { current_password: 'StrongPass123!', new_password: 'NewStrongPass456!' },
      '127.0.0.1',
    );
    expect(changed.must_change_password).toBe(false);

    // Setup TOTP -> bad code -> good code
    const setup = await service.setupTotp('user-1');
    expect(setup.qr_data_url).toContain('data:image/png');
    await expect(service.verifyAndEnableTotp('user-1', '000000', '127.0.0.1')).rejects.toMatchObject({
      status: HttpStatus.BAD_REQUEST,
    });
    const enabled = await service.verifyAndEnableTotp('user-1', generateTotpCode(setup.secret), '127.0.0.1');
    expect(enabled.totp_enabled).toBe(true);

    // Login with TOTP enabled
    userRow.totpSecret = sealedTotp;
    await expect(
      service.login({ email: 'admin@resid.local', password: 'NewStrongPass456!', remember_me: false }, '127.0.0.1'),
    ).rejects.toMatchObject({ status: HttpStatus.UNAUTHORIZED });
    await expect(
      service.login(
        { email: 'admin@resid.local', password: 'NewStrongPass456!', totp_code: '000000', remember_me: false },
        '127.0.0.1',
      ),
    ).rejects.toMatchObject({ status: HttpStatus.UNAUTHORIZED });
    const loggedIn = await service.login(
      {
        email: 'admin@resid.local',
        password: 'NewStrongPass456!',
        totp_code: generateTotpCode(rawTotp),
        remember_me: true,
      },
      '127.0.0.1',
    );
    expect(loggedIn.access_token).toBeTruthy();

    await service.logout(loggedIn.refresh_token, '127.0.0.1', 'Vitest');
    await service.logout(undefined, '127.0.0.1', 'Vitest');
    await service.logout('invalid.token', '127.0.0.1', 'Vitest');

    // Redis 'wait' lazy-connect branch + changePassword inactive user + refresh error branch
    (redis.client as { status: string; connect?: () => Promise<void> }).status = 'wait';
    (redis.client as { status: string; connect?: () => Promise<void> }).connect = vi.fn(async () => undefined);
    expect((await service.setupTotp('user-1')).secret).toBeTruthy();
    await expect(service.verifyAndEnableTotp('user-1', '000000', '127.0.0.1')).rejects.toMatchObject({
      status: HttpStatus.BAD_REQUEST,
    });
    await expect(service.refresh('not-a-jwt')).rejects.toMatchObject({ status: HttpStatus.UNAUTHORIZED });
    userRow.status = 'disabled';
    await expect(
      service.changePassword('user-1', { current_password: 'NewStrongPass456!', new_password: 'AnotherPass789!' }, '127.0.0.1'),
    ).rejects.toMatchObject({ status: HttpStatus.NOT_FOUND });
    userRow.status = 'active';

    // Lockout after 10 failures + user not found branches
    failMap.set('totp:user-1', 10);
    await expect(service.verifyAndEnableTotp('user-1', '000000', '127.0.0.1')).rejects.toMatchObject({
      status: HttpStatus.TOO_MANY_REQUESTS,
    });
    userRow = null;
    await expect(service.getMe('missing')).rejects.toMatchObject({ status: HttpStatus.NOT_FOUND });
    await expect(service.setupTotp('missing')).rejects.toMatchObject({ status: HttpStatus.NOT_FOUND });
  });

  it('covers UnmatchedService list candidate matching, confirmToOrder race guard, and ignore', async () => {
    const now = new Date('2026-12-06T10:00:00Z');
    const inbound = {
      id: 'inb-u1',
      merchantId: 'merch-1',
      deviceId: 'dev-1',
      cardId: 'card-1',
      source: 'sms' as const,
      sender: 'BankMelli',
      packageName: null,
      body: 'واریز ۱۰۰٬۰۴۲',
      bankTs: now,
      receivedAt: now,
      parsed: { amountRial: 100042 },
      matchStatus: 'unmatched' as 'unmatched' | 'invalid' | 'matched',
      failureReason: 'NO_MATCHING_PENDING_ORDER',
    };
    let lockedInbound: typeof inbound | null = inbound;
    let lockedOrder: ReturnType<typeof makeOrderEntity> | null = makeOrderEntity({ id: 'ord-u1', status: 'pending' });
    let markConfirmedOk = true;
    let findByIdRow: typeof inbound | null = inbound;

    const repo = {
      findPaginated: vi.fn(async () => ({ items: [inbound], total: 1 })),
      findCandidateOrders: vi.fn(async () => [
        {
          id: 'ord-u1',
          merchantId: 'merch-1',
          merchantName: 'Shop',
          cardOwnerId: 'merch-1',
          merchantOrderRef: 'ORD-U1',
          totalAmountRial: 100042n,
          cardId: 'card-1',
          status: 'pending',
          expiresAt: new Date(now.getTime() + 60_000),
        },
      ]),
      runInTransaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb({})),
      lockInbound: vi.fn(async () => lockedInbound),
      lockOrderOnCardOf: vi.fn(async () => lockedOrder),
      markConfirmed: vi.fn(async () => markConfirmedOk),
      findMerchantWebhookUrl: vi.fn(async () => 'https://shop.test/hook'),
      insertWebhookDelivery: vi.fn(async () => ({ id: 'del-u1' })),
      findById: vi.fn(async () => findByIdRow),
      markIgnored: vi.fn(async () => ({ ...inbound, matchStatus: 'ignored', failureReason: 'manual ignore' })),
    } as unknown as UnmatchedRepository;

    const tenancy = { resolveMerchantScope: vi.fn(async (m?: string) => m) } as unknown as TenancyService;
    const queue = { enqueueWebhookDelivery: vi.fn(async () => undefined) } as unknown as QueueService;
    const audit = { log: vi.fn(async () => undefined) } as unknown as AuditService;

    const service = new UnmatchedService(repo, tenancy, queue, audit);
    const admin = makeAdminCtx();

    const listRes = await service.list(admin, { merchant_id: 'merch-1', include_invalid: false, page: 1, limit: 25 });
    expect(listRes.items[0]?.candidate_orders[0]?.id).toBe('ord-u1');

    // Invalid/negative parsed amount branches + list with non-object parsed
    (repo.findPaginated as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      items: [
        { ...inbound, id: 'inb-u2', parsed: null },
        { ...inbound, id: 'inb-u3', parsed: { amountRial: -10 } },
        { ...inbound, id: 'inb-u4', parsed: { other: 1 } },
      ],
      total: 3,
    });
    const invalidParsedList = await service.list(admin, { include_invalid: true, page: 1, limit: 25, export: 'csv' });
    expect(invalidParsedList.items[0]?.candidate_orders).toEqual([]);

    const confirmed = await service.confirmToOrder(admin, 'inb-u1', 'ord-u1', '127.0.0.1');
    expect(confirmed.match_status).toBe('matched');
    expect(queue.enqueueWebhookDelivery).toHaveBeenCalledWith('del-u1');

    // Webhook URL absent + non-pending order branches
    (repo.findMerchantWebhookUrl as ReturnType<typeof vi.fn>).mockResolvedValueOnce(null);
    await service.confirmToOrder(admin, 'inb-u1', 'ord-u1', '127.0.0.1');
    lockedOrder = makeOrderEntity({ id: 'ord-u1', status: 'paid' });
    await expect(service.confirmToOrder(admin, 'inb-u1', 'ord-u1', '127.0.0.1')).rejects.toMatchObject({
      status: HttpStatus.CONFLICT,
    });
    lockedOrder = makeOrderEntity({ id: 'ord-u1', status: 'pending' });

    markConfirmedOk = false;
    await expect(service.confirmToOrder(admin, 'inb-u1', 'ord-u1', '127.0.0.1')).rejects.toMatchObject({
      status: HttpStatus.CONFLICT,
    });

    lockedOrder = null;
    await expect(service.confirmToOrder(admin, 'inb-u1', 'missing-ord', '127.0.0.1')).rejects.toMatchObject({
      status: HttpStatus.NOT_FOUND,
    });

    lockedInbound = { ...inbound, matchStatus: 'matched' };
    await expect(service.confirmToOrder(admin, 'inb-u1', 'ord-u1', '127.0.0.1')).rejects.toMatchObject({
      status: HttpStatus.CONFLICT,
    });

    lockedInbound = null;
    await expect(service.confirmToOrder(admin, 'missing-inb', 'ord-u1', '127.0.0.1')).rejects.toMatchObject({
      status: HttpStatus.NOT_FOUND,
    });

    expect((await service.ignore(admin, 'inb-u1', 'spam', '127.0.0.1')).match_status).toBe('ignored');
    findByIdRow = null;
    await expect(service.ignore(admin, 'missing', 'spam', '127.0.0.1')).rejects.toMatchObject({
      status: HttpStatus.NOT_FOUND,
    });
    expect(AppProblemException).toBeDefined();
  });
});
