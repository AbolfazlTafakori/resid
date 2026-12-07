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
  it.each(['paid', 'cooling', 'expired', 'cancelled'] as const)(
    'rejects confirming an order in non-pending status "%s"',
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
        lockOrderForMerchant: vi.fn().mockResolvedValue({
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
});
