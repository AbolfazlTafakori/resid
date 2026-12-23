import { describe, expect, it, vi } from 'vitest';
import { ERROR_CODES } from '@resid/shared';
import { AppProblemException } from '../../src/common/errors/problem.exception';
import type { TenancyService } from '../../src/common/tenancy/tenancy.service';
import type { AdminAuthContext } from '../../src/common/types/auth.types';
import type { AuditService } from '../../src/modules/audit/audit.service';
import type { UnmatchedRepository, UnmatchedTx } from '../../src/modules/unmatched/unmatched.repository';
import { UnmatchedService } from '../../src/modules/unmatched/unmatched.service';
import type { QueueService } from '../../src/worker/queue.service';

const adminCtx: AdminAuthContext = {
  userId: 'admin-1',
  email: 'admin@resid.local',
  memberships: [{ merchantId: 'merch-1', role: 'owner' }],
};

describe('UnmatchedService manual confirm invariants (B4)', () => {
  it.each(['paid', 'paid_review', 'cancelled', 'reversed'] as const)(
    'rejects confirming an order in status "%s"',
    async (orderStatus) => {
      const markConfirmed = vi.fn();
      const repo = {
        runInTransaction: vi
          .fn()
          .mockImplementation(async (fn: (tx: UnmatchedTx) => Promise<unknown>) =>
            fn({} as UnmatchedTx),
          ),
        lockInbound: vi.fn().mockResolvedValue({
          id: 'inb-1',
          merchantId: 'merch-1',
          matchStatus: 'unmatched',
        }),
        lockOrderOnCardOf: vi.fn().mockResolvedValue({
          id: 'ord-1',
          merchantId: 'merch-1',
          status: orderStatus,
        }),
        markConfirmed,
      } as unknown as UnmatchedRepository;

      const tenancy = {
        resolveMerchantScope: vi.fn().mockResolvedValue('merch-1'),
      } as unknown as TenancyService;

      const queue = {
        enqueueWebhookDelivery: vi.fn(),
      } as unknown as QueueService;

      const audit = {
        log: vi.fn(),
      } as unknown as AuditService;

      const service = new UnmatchedService(repo, tenancy, queue, audit);

      try {
        await service.confirmToOrder(adminCtx, 'inb-1', 'ord-1', '127.0.0.1');
        expect.fail('Expected ORDER_NOT_PENDING');
      } catch (err) {
        expect(err).toBeInstanceOf(AppProblemException);
        expect((err as AppProblemException).code).toBe(ERROR_CODES.ORDER_NOT_PENDING);
      }
      expect(markConfirmed).not.toHaveBeenCalled();
    },
  );

  function makeService(repo: Partial<UnmatchedRepository>) {
    const audit = { log: vi.fn() } as unknown as AuditService;
    const service = new UnmatchedService(
      {
        runInTransaction: vi.fn(async (fn: (tx: UnmatchedTx) => Promise<unknown>) =>
          fn({} as UnmatchedTx),
        ),
        ...repo,
      } as unknown as UnmatchedRepository,
      { resolveMerchantScope: vi.fn().mockResolvedValue('merch-1') } as unknown as TenancyService,
      { enqueueWebhookDelivery: vi.fn() } as unknown as QueueService,
      audit,
    );
    return { service, audit };
  }

  it.each(['cooling', 'expired'] as const)(
    'records money that arrived for a %s order and audits both amounts',
    async (status) => {
      const markConfirmed = vi.fn().mockResolvedValue(true);
      const { service, audit } = makeService({
        lockInbound: vi.fn().mockResolvedValue({
          id: 'inb-1',
          merchantId: 'merch-1',
          matchStatus: 'unmatched',
          parsed: { amountRial: 10000 },
        }),
        lockOrderOnCardOf: vi
          .fn()
          .mockResolvedValue({ id: 'ord-1', status, totalAmountRial: 10040n }),
        markConfirmed,
        findMerchantWebhookUrl: vi.fn().mockResolvedValue(null),
      });

      await service.confirmToOrder(adminCtx, 'inb-1', 'ord-1', '127.0.0.1');

      expect(markConfirmed).toHaveBeenCalledTimes(1);
      expect(audit.log).toHaveBeenCalledWith(
        expect.objectContaining({
          after: {
            match_status: 'matched',
            order_id: 'ord-1',
            order_status: 'paid',
            parsed_amount_rial: 10000,
            order_total_amount_rial: 10040,
          },
        }),
      );
    },
  );

  it.each(['matched', 'reversed'] as const)('refuses to ignore a %s message', async (matchStatus) => {
    const { service, audit } = makeService({
      findById: vi.fn().mockResolvedValue({ id: 'inb-1', merchantId: 'merch-1', matchStatus }),
      markIgnored: vi.fn().mockResolvedValue(null),
    });

    await expect(service.ignore(adminCtx, 'inb-1', 'x', '127.0.0.1')).rejects.toMatchObject({
      code: ERROR_CODES.CONFLICT,
    });
    expect(audit.log).not.toHaveBeenCalled();
  });

  it('suggests expired, cancelled and rounded orders with their status and difference', async () => {
    const at = new Date('2026-12-06T12:00:00Z');
    const order = {
      merchantId: 'merch-1',
      merchantName: 'Shop',
      cardOwnerId: 'merch-1',
      cardId: 'card-1',
      merchantOrderRef: 'R',
      baseAmountRial: 9000n,
      totalAmountRial: 10000n,
      reservedAt: new Date(at.getTime() - 3_600_000),
      expiresAt: new Date(at.getTime() - 1_800_000),
      paidAt: null,
      updatedAt: new Date(at.getTime() - 600_000),
    };
    const { service } = makeService({
      findPaginated: vi.fn().mockResolvedValue({
        items: [
          {
            id: 'inb-1',
            merchantId: 'merch-1',
            cardId: 'card-1',
            bankTs: at,
            receivedAt: at,
            parsed: { amountRial: 10000 },
          },
        ],
        total: 1,
      }),
      findCandidateOrders: vi.fn().mockResolvedValue([
        { ...order, id: 'expired', status: 'expired' },
        { ...order, id: 'cancelled', status: 'cancelled' },
        { ...order, id: 'rounded', status: 'pending', baseAmountRial: 10000n, totalAmountRial: 10040n },
        { ...order, id: 'other-card', status: 'expired', cardId: 'card-2' },
      ]),
    });

    const res = await service.list(adminCtx, { include_invalid: true, page: 1, limit: 25 });

    expect(
      res.items[0]?.candidate_orders.map((c) => [c.id, c.status, c.amount_diff_rial]),
    ).toEqual([
      ['expired', 'expired', 0],
      ['cancelled', 'cancelled', 0],
      ['rounded', 'pending', -40],
    ]);
  });
});
