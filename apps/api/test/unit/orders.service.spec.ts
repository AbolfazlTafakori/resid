import { describe, expect, it, vi } from 'vitest';
import { ERROR_CODES } from '@resid/shared';
import { AppProblemException } from '../../src/common/errors/problem.exception';
import type { MetricsService } from '../../src/common/metrics/metrics.service';
import type { RedisService } from '../../src/common/redis/redis.service';
import type { TenancyService } from '../../src/common/tenancy/tenancy.service';
import type { MerchantAuthContext } from '../../src/common/types/auth.types';
import type { AuditService } from '../../src/modules/audit/audit.service';
import { OrdersService } from '../../src/modules/orders/orders.service';
import type { OrdersRepository } from '../../src/modules/orders/orders.repository';
import { OrderEffectsService } from '../../src/worker/order-effects.service';
import type { QueueService } from '../../src/worker/queue.service';

const merchantCtx: MerchantAuthContext = {
  merchantId: '11111111-1111-1111-1111-111111111111',
  apiKeyId: '22222222-2222-2222-2222-222222222222',
  keyId: 'rk_test_001',
  scopes: ['orders:read', 'orders:write'],
  settings: {},
};

const sampleCard = {
  id: '33333333-3333-3333-3333-333333333333',
  merchantId: merchantCtx.merchantId,
  bankCode: 'melli',
  cardNumberMasked: '6037-99**-****-1234',
  cardNumberEncrypted: null,
  accountNumber: null,
  sheba: 'IR060170000000100324200001',
  ownerName: 'Test Shop',
  status: 'active' as const,
  deletedAt: null,
  createdAt: new Date(),
  updatedAt: new Date(),
};

type TryInsertFn = OrdersRepository['tryInsertReservation'];

function createOrdersService(repoOverrides: Partial<OrdersRepository> = {}) {
  const repo = {
    findMerchantPlanFeeAndBounds: vi.fn().mockResolvedValue(null),
    findActiveCard: vi.fn<OrdersRepository['findActiveCard']>().mockResolvedValue(sampleCard),
    findPayableCards: vi
      .fn<OrdersRepository['findPayableCards']>()
      .mockResolvedValue([sampleCard]),
    findByMerchantRef: vi.fn<OrdersRepository['findByMerchantRef']>().mockResolvedValue(null),
    tryInsertReservation: vi.fn<TryInsertFn>(),
    ...repoOverrides,
  } as unknown as OrdersRepository;

  const redis = {
    getIdempotency: vi.fn().mockResolvedValue(null),
    setIdempotency: vi.fn().mockResolvedValue(undefined),
  } as unknown as RedisService;

  const queue = {
    enqueueOrderExpiry: vi.fn().mockResolvedValue(undefined),
  } as unknown as QueueService;

  const metrics = {
    incCounter: vi.fn(),
  } as unknown as MetricsService;

  const tenancy = {} as TenancyService;
  const audit = { log: vi.fn() } as unknown as AuditService;

  const effects = new OrderEffectsService(queue, metrics);

  return {
    service: new OrdersService(repo, redis, effects, tenancy, audit),
    repo,
    queue,
  };
}

describe('OrdersService Reserve Algorithm', () => {
  it('reserves a unique amount with +15m expiry and +45m cooldown', async () => {
    const tryInsertReservation = vi.fn<TryInsertFn>(async (params) => ({
      id: '44444444-4444-4444-4444-444444444444',
      merchantId: params.merchantId,
      cryptoDepositId: null,
      cardId: params.cardId,
      merchantOrderRef: params.merchantOrderRef,
      baseAmountRial: params.baseAmountRial,
      code: params.code,
      totalAmountRial: params.totalAmountRial,
      feeRial: 0n,
      netRial: params.totalAmountRial,
      status: 'pending',
      reservedAt: params.reservedAt,
      expiresAt: params.expiresAt,
      cooldownUntil: params.cooldownUntil,
      paidAt: null,
      escalatedAt: null,
      matchedInboundId: null,
      metadata: params.metadata,
      createdAt: params.reservedAt,
      updatedAt: params.reservedAt,
    }));

    const { service, repo, queue } = createOrdersService({ tryInsertReservation });

    const result = await service.reserveOrder(
      merchantCtx,
      { merchant_order_ref: 'REF-1', base_amount_rial: 10000 },
      undefined,
      () => 4,
    );

    expect(result.total_amount_rial).toBe(10040);
    expect(result.total_amount_rial % 10).toBe(0);
    expect(result.code).toBe(40);
    expect(result.card_number_masked).toBe('6037-99**-****-1234');
    expect(repo.tryInsertReservation).toHaveBeenCalledTimes(1);
    const callArg = tryInsertReservation.mock.calls[0]?.[0];
    expect(callArg).toBeDefined();
    if (!callArg) return;
    expect(callArg.expiresAt.getTime() - callArg.reservedAt.getTime()).toBe(15 * 60_000);
    expect(callArg.cooldownUntil.getTime() - callArg.reservedAt.getTime()).toBe(45 * 60_000);
    expect(queue.enqueueOrderExpiry).toHaveBeenCalledTimes(1);
  });

  it('retries on amount collision and succeeds within 5 attempts', async () => {
    let calls = 0;
    const tryInsertReservation = vi.fn<TryInsertFn>(async (params) => {
      calls++;
      if (calls < 4) return null;
      return {
        id: '55555555-5555-5555-5555-555555555555',
        merchantId: params.merchantId,
        cryptoDepositId: null,
        cardId: params.cardId,
        merchantOrderRef: params.merchantOrderRef,
        baseAmountRial: params.baseAmountRial,
        code: params.code,
        totalAmountRial: params.totalAmountRial,
        feeRial: 0n,
        netRial: params.totalAmountRial,
        status: 'pending',
        reservedAt: params.reservedAt,
        expiresAt: params.expiresAt,
        cooldownUntil: params.cooldownUntil,
        paidAt: null,
        escalatedAt: null,
        matchedInboundId: null,
        metadata: {},
        createdAt: params.reservedAt,
        updatedAt: params.reservedAt,
      };
    });

    const { service, repo } = createOrdersService({ tryInsertReservation });

    const codes = [1, 1, 1, 5];
    let idx = 0;
    const res = await service.reserveOrder(
      merchantCtx,
      { merchant_order_ref: 'REF-2', base_amount_rial: 10000 },
      undefined,
      () => codes[idx++] ?? 5,
    );

    expect(repo.tryInsertReservation).toHaveBeenCalledTimes(4);
    expect(res.total_amount_rial).toBe(10050);
    expect(res.total_amount_rial % 10).toBe(0);
  });

  it('throws AMOUNT_RANGE_EXHAUSTED after 10 collisions when no code is free', async () => {
    const everyTotal = new Set(Array.from({ length: 9_999 }, (_, i) => BigInt(10001 + i)));
    const { service, repo } = createOrdersService({
      tryInsertReservation: vi.fn<TryInsertFn>().mockResolvedValue(null),
      findHeldTotals: vi.fn<OrdersRepository['findHeldTotals']>().mockResolvedValue(everyTotal),
    });

    await expect(
      service.reserveOrder(
        merchantCtx,
        { merchant_order_ref: 'REF-3', base_amount_rial: 10000 },
        undefined,
        () => 12,
      ),
    ).rejects.toMatchObject({
      code: ERROR_CODES.AMOUNT_RANGE_EXHAUSTED,
    });
    expect(repo.tryInsertReservation).toHaveBeenCalledTimes(10);
  });

  it('reserves the one free Toman-aligned code when random picks keep colliding', async () => {
    const tryInsertReservation = vi.fn<TryInsertFn>(async (params) =>
      params.code === 170
        ? ({
            id: 'order-free',
            code: params.code,
            totalAmountRial: params.totalAmountRial,
            expiresAt: params.expiresAt,
          } as Awaited<ReturnType<TryInsertFn>>)
        : null,
    );
    // base 10000 allows codes 10..9990; all but 170 are held
    const held = new Set(
      Array.from({ length: 999 }, (_, i) => 10000n + BigInt((i + 1) * 10)).filter(
        (total) => total !== 10170n,
      ),
    );
    const { service } = createOrdersService({
      tryInsertReservation,
      findHeldTotals: vi.fn<OrdersRepository['findHeldTotals']>().mockResolvedValue(held),
    });

    const res = await service.reserveOrder(
      merchantCtx,
      { merchant_order_ref: 'REF-FREE', base_amount_rial: 10000 },
      undefined,
      (min) => min,
    );

    expect(res.total_amount_rial).toBe(10170);
    expect(tryInsertReservation).toHaveBeenCalledTimes(11);
    expect(tryInsertReservation.mock.calls[0]?.[0].reuseWindowMs).toBe(45 * 60_000);
  });

  it('throws DUPLICATE_ORDER_REF when merchant_order_ref already exists', async () => {
    const { service } = createOrdersService({
      findByMerchantRef: vi.fn<OrdersRepository['findByMerchantRef']>().mockResolvedValue({
        id: 'existing',
      } as Awaited<ReturnType<OrdersRepository['findByMerchantRef']>>),
    });

    try {
      await service.reserveOrder(merchantCtx, {
        merchant_order_ref: 'DUP-REF',
        base_amount_rial: 10000,
      });
      expect.fail('Expected DUPLICATE_ORDER_REF');
    } catch (err) {
      expect(err).toBeInstanceOf(AppProblemException);
      expect((err as AppProblemException).code).toBe(ERROR_CODES.DUPLICATE_ORDER_REF);
    }
  });

  it('guarantees unique reserved amounts under concurrent reservation calls', async () => {
    const takenTotals = new Set<string>();
    const { service } = createOrdersService({
      tryInsertReservation: vi.fn<TryInsertFn>(async (params) => {
        const key = `${params.merchantId}:${params.cardId}:${params.totalAmountRial.toString()}`;
        if (takenTotals.has(key)) {
          return null;
        }
        takenTotals.add(key);
        return {
          id: `order-${takenTotals.size}`,
          merchantId: params.merchantId,
          cryptoDepositId: null,
          cardId: params.cardId,
          merchantOrderRef: params.merchantOrderRef,
          baseAmountRial: params.baseAmountRial,
          code: params.code,
          totalAmountRial: params.totalAmountRial,
          feeRial: 0n,
          netRial: params.totalAmountRial,
          status: 'pending',
          reservedAt: params.reservedAt,
          expiresAt: params.expiresAt,
          cooldownUntil: params.cooldownUntil,
          paidAt: null,
          escalatedAt: null,
          matchedInboundId: null,
          metadata: {},
          createdAt: params.reservedAt,
          updatedAt: params.reservedAt,
        };
      }),
    });

    const results = await Promise.all(
      Array.from({ length: 12 }, (_, i) =>
        service.reserveOrder(merchantCtx, {
          merchant_order_ref: `CONC-${i}`,
          base_amount_rial: 100000,
        }),
      ),
    );

    const uniqueTotals = new Set(results.map((r) => r.total_amount_rial));
    expect(uniqueTotals.size).toBe(12);
    for (const r of results) {
      expect(r.total_amount_rial % 10).toBe(0);
      expect(r.code % 10).toBe(0);
    }

    // Even when a caller supplies a non-multiple-of-10 Rial base amount, total_amount_rial aligns to 10 Rials (exact Toman * 10).
    const alignedOdd = await service.reserveOrder(
      merchantCtx,
      { merchant_order_ref: 'ODD-BASE-1', base_amount_rial: 2000003 },
      undefined,
      () => 1,
    );
    expect(alignedOdd.code).toBe(17);
    expect(alignedOdd.total_amount_rial).toBe(2000020);
    expect(alignedOdd.total_amount_rial % 10).toBe(0);
  });
});
