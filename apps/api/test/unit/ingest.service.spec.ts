import { describe, expect, it, vi } from 'vitest';
import type { MetricsService } from '../../src/common/metrics/metrics.service';
import { TenancyService } from '../../src/common/tenancy/tenancy.service';
import type { AppConfigService } from '../../src/common/config/app-config.service';
import type { AdminAuthContext, DeviceAuthContext } from '../../src/common/types/auth.types';
import type { AuditService } from '../../src/modules/audit/audit.service';
import type { BankPatternsService } from '../../src/modules/bank-patterns/bank-patterns.service';
import type { DbTx, IngestRepository } from '../../src/modules/ingest/ingest.repository';
import { IngestService } from '../../src/modules/ingest/ingest.service';
import { OrderEffectsService } from '../../src/worker/order-effects.service';
import type { QueueService } from '../../src/worker/queue.service';

const deviceCtx: DeviceAuthContext = {
  deviceId: 'dev-id-1',
  deviceUuid: 'demo-device-001',
  merchantId: 'merch-1',
  cardId: 'card-1',
  cardBankCode: 'melli',
  cardLast4: '1234',
  settings: {},
};

const parsedOk = {
  ok: true as const,
  parsed: {
    bankCode: 'melli',
    patternId: 'pat-1',
    patternVersion: 1,
    amountRial: 10045,
    cardLast4: '1234',
    rawAmountText: '10,045',
    amountUnit: 'rial' as const,
  },
};

function makeIngestService(overrides: {
  tryInsertNewInbound?: IngestRepository['tryInsertNewInbound'];
  findByDedupeHash?: IngestRepository['findByDedupeHash'];
  lockCandidateOrders?: IngestRepository['lockCandidateOrders'];
  markOrderPaid?: IngestRepository['markOrderPaid'];
  updateInboundStatus?: IngestRepository['updateInboundStatus'];
  findMerchantWebhookUrl?: IngestRepository['findMerchantWebhookUrl'];
  createWebhookDelivery?: IngestRepository['createWebhookDelivery'];
  findById?: IngestRepository['findById'];
  lockInboundById?: IngestRepository['lockInboundById'];
  findCardBankCode?: IngestRepository['findCardBankCode'];
  findPendingOrdersForMerchant?: IngestRepository['findPendingOrdersForMerchant'];
  lockReversiblePaidOrder?: IngestRepository['lockReversiblePaidOrder'];
  markOrderReversed?: IngestRepository['markOrderReversed'];
  reverseLinkedPaymentLinkInTx?: IngestRepository['reverseLinkedPaymentLinkInTx'];
  parseInbound?: BankPatternsService['parseInbound'];
  parseReversal?: BankPatternsService['parseReversal'];
}) {
  const repo = {
    runInTransaction: vi
      .fn()
      .mockImplementation(async (fn: (tx: DbTx) => Promise<unknown>) => fn({} as DbTx)),
    tryInsertNewInbound:
      overrides.tryInsertNewInbound ??
      vi.fn().mockResolvedValue({
        id: 'inb-1',
        matchStatus: 'new',
      }),
    findByDedupeHash: overrides.findByDedupeHash ?? vi.fn(),
    lockCandidateOrders: overrides.lockCandidateOrders ?? vi.fn().mockResolvedValue([]),
    markOrderPaid: overrides.markOrderPaid ?? vi.fn().mockResolvedValue({ id: 'ord-1' }),
    updateInboundStatus: overrides.updateInboundStatus ?? vi.fn().mockResolvedValue(undefined),
    findMerchantWebhookUrl:
      overrides.findMerchantWebhookUrl ?? vi.fn().mockResolvedValue('https://shop.test/hook'),
    findAutoConfirmLimits: vi.fn().mockResolvedValue({ planLimit: null, settings: {} }),
    insertPaidReviewAlertInTx: vi.fn().mockResolvedValue(undefined),
    createWebhookDelivery:
      overrides.createWebhookDelivery ?? vi.fn().mockResolvedValue({ id: 'del-1' }),
    findById: overrides.findById ?? vi.fn().mockResolvedValue(null),
    lockInboundById: overrides.lockInboundById ?? vi.fn().mockResolvedValue(null),
    findCardBankCode: overrides.findCardBankCode ?? vi.fn().mockResolvedValue('melli'),
    findPendingOrdersForMerchant: overrides.findPendingOrdersForMerchant ?? vi.fn().mockResolvedValue([]),
    lockReversiblePaidOrder: overrides.lockReversiblePaidOrder ?? vi.fn().mockResolvedValue(null),
    markOrderReversed:
      overrides.markOrderReversed ?? vi.fn().mockResolvedValue({ id: 'ord-1', status: 'reversed' }),
    reverseLinkedPaymentLinkInTx:
      overrides.reverseLinkedPaymentLinkInTx ?? vi.fn().mockResolvedValue(null),
    insertReversalAlertInTx: vi.fn().mockResolvedValue(undefined),
  } as unknown as IngestRepository;

  const bankPatterns = {
    parseInbound: overrides.parseInbound ?? vi.fn().mockResolvedValue(parsedOk),
    parseReversal: overrides.parseReversal ?? vi.fn().mockResolvedValue({ ok: false }),
    detectBankHintFromBody: vi.fn().mockReturnValue({ bank_code: 'melli', bank_name_fa: 'بانک ملی ایران' }),
    findPatternsForBank: vi.fn().mockResolvedValue([]),
    getBankCatalogSummary: vi.fn().mockReturnValue([{ bank_code: 'melli', bank_name_fa: 'بانک ملی ایران' }]),
  } as unknown as BankPatternsService;

  const queue = {
    enqueueWebhookDelivery: vi.fn().mockResolvedValue(undefined),
    enqueueAdminNotification: vi.fn().mockResolvedValue(undefined),
  } as unknown as QueueService;

  const metrics = {
    incCounter: vi.fn(),
    observeHistogram: vi.fn(),
  } as unknown as MetricsService;

  const tenancy = new TenancyService(
    {
      isSingleTenant: false,
      env: { TENANCY_MODE: 'multi', SINGLE_TENANT_MERCHANT_ID: undefined },
    } as unknown as AppConfigService,
    {} as never,
  );

  const audit = {
    log: vi.fn().mockResolvedValue(undefined),
  } as unknown as AuditService;

  const effects = new OrderEffectsService(queue, metrics);

  const config = {
    env: { MATCH_WINDOW_GRACE_MINUTES: 5 },
  } as unknown as AppConfigService;

  return {
    service: new IngestService(repo, bankPatterns, effects, tenancy, audit, config),
    repo,
    queue,
    audit,
    bankPatterns,
  };
}

describe('IngestService Match Algorithm', () => {
  const baseInput = {
    source: 'sms' as const,
    sender: 'BankMelli',
    package_name: null,
    body: 'بانک ملی ایران\nانتقال به کارت *1234\nمبلغ: 10,045 ریال',
    bank_ts: new Date().toISOString(),
  };

  it('matches exactly one pending order and enqueues order.paid webhook', async () => {
    const markOrderPaid = vi.fn().mockResolvedValue({ id: 'ord-1' });
    const updateInboundStatus = vi.fn().mockResolvedValue(undefined);
    const { service, queue } = makeIngestService({
      lockCandidateOrders: vi.fn().mockResolvedValue([
        {
          id: 'ord-1',
          merchantId: 'merch-1',
          cardId: 'card-1',
          merchantOrderRef: 'INV-1',
          baseAmountRial: 10000n,
          code: 45,
          totalAmountRial: 10045n,
          status: 'pending',
        },
      ]),
      markOrderPaid,
      updateInboundStatus,
    });

    const res = await service.ingestMessage(deviceCtx, baseInput);
    expect(res).toEqual({
      accepted: true,
      dedupe: false,
      match: true,
      inbound_id: 'inb-1',
      match_status: 'matched',
      order_id: 'ord-1',
    });
    expect(markOrderPaid).toHaveBeenCalledTimes(1);
    expect(queue.enqueueWebhookDelivery).toHaveBeenCalledWith('del-1');
    expect(queue.enqueueAdminNotification).not.toHaveBeenCalled();
  });

  it('flags an already-paid order as reversed when a reversal SMS arrives', async () => {
    const markOrderReversed = vi.fn().mockResolvedValue({ id: 'ord-1', status: 'reversed' });
    const updateInboundStatus = vi.fn().mockResolvedValue(undefined);
    const { service, queue } = makeIngestService({
      parseInbound: vi
        .fn()
        .mockResolvedValue({ ok: false, reason: 'REVERSAL_OR_FAILED_MESSAGE' }),
      parseReversal: vi
        .fn()
        .mockResolvedValue({ ok: true, amountRial: 10045, cardLast4: '1234', bankCode: 'melli' }),
      lockReversiblePaidOrder: vi.fn().mockResolvedValue({
        id: 'ord-1',
        merchantId: 'merch-1',
        cardId: 'card-1',
        merchantOrderRef: 'INV-1',
        totalAmountRial: 10045n,
        status: 'paid',
      }),
      markOrderReversed,
      updateInboundStatus,
    });

    const res = await service.ingestMessage(deviceCtx, {
      ...baseInput,
      body: 'بانک ملی ایران\nبرگشت واریز\nمبلغ: 10,045 ریال\nکارت *1234',
    });

    expect(res.match_status).toBe('reversed');
    expect(res.order_id).toBe('ord-1');
    expect(markOrderReversed).toHaveBeenCalledTimes(1);
    expect(updateInboundStatus).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ matchStatus: 'reversed', matchedOrderId: 'ord-1' }),
    );
    expect(queue.enqueueWebhookDelivery).toHaveBeenCalledWith('del-1');
  });

  it('does not reverse anything when no matching paid order is found', async () => {
    const markOrderReversed = vi.fn();
    const { service } = makeIngestService({
      parseInbound: vi
        .fn()
        .mockResolvedValue({ ok: false, reason: 'REVERSAL_OR_FAILED_MESSAGE' }),
      parseReversal: vi
        .fn()
        .mockResolvedValue({ ok: true, amountRial: 10045, cardLast4: '1234', bankCode: 'melli' }),
      lockReversiblePaidOrder: vi.fn().mockResolvedValue(null),
      markOrderReversed,
    });

    const res = await service.ingestMessage(deviceCtx, {
      ...baseInput,
      body: 'بانک ملی ایران\nبرگشت واریز\nمبلغ: 10,045 ریال',
    });

    expect(res.match_status).toBe('invalid');
    expect(markOrderReversed).not.toHaveBeenCalled();
  });

  it('returns dedupe=true without re-processing when dedupe_hash exists', async () => {
    const { service, repo, queue } = makeIngestService({
      tryInsertNewInbound: vi.fn().mockResolvedValue(null),
      findByDedupeHash: vi.fn().mockResolvedValue({
        id: 'inb-existing',
        matchStatus: 'matched',
        matchedOrderId: 'ord-existing',
      }),
    });

    const res = await service.ingestMessage(deviceCtx, baseInput);
    expect(res).toEqual({
      accepted: true,
      dedupe: true,
      match: true,
      inbound_id: 'inb-existing',
      match_status: 'matched',
      order_id: 'ord-existing',
    });
    expect(repo.lockCandidateOrders).not.toHaveBeenCalled();
    expect(queue.enqueueWebhookDelivery).not.toHaveBeenCalled();
  });

  it('marks inbound as unmatched when zero orders match (e.g. cooling/expired/late)', async () => {
    const updateInboundStatus = vi.fn().mockResolvedValue(undefined);
    const { service, queue } = makeIngestService({
      lockCandidateOrders: vi.fn().mockResolvedValue([]),
      updateInboundStatus,
    });

    const res = await service.ingestMessage(deviceCtx, baseInput);
    expect(res.match).toBe(false);
    expect(res.match_status).toBe('unmatched');
    expect(updateInboundStatus).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        matchStatus: 'unmatched',
        failureReason: 'NO_MATCHING_PENDING_ORDER',
      }),
    );
    expect(queue.enqueueAdminNotification).toHaveBeenCalledTimes(1);
    expect(queue.enqueueWebhookDelivery).not.toHaveBeenCalled();
  });

  it('never auto-confirms when multiple orders match (marks unmatched + notifies admin)', async () => {
    const markOrderPaid = vi.fn();
    const updateInboundStatus = vi.fn().mockResolvedValue(undefined);
    const { service, queue } = makeIngestService({
      lockCandidateOrders: vi.fn().mockResolvedValue([{ id: 'ord-1' }, { id: 'ord-2' }]),
      markOrderPaid,
      updateInboundStatus,
    });

    const res = await service.ingestMessage(deviceCtx, baseInput);
    expect(res.match).toBe(false);
    expect(res.match_status).toBe('unmatched');
    expect(markOrderPaid).not.toHaveBeenCalled();
    expect(updateInboundStatus).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        failureReason: 'MULTIPLE_MATCHING_ORDERS',
      }),
    );
    expect(queue.enqueueAdminNotification).toHaveBeenCalledTimes(1);
  });

  it('marks inbound as invalid when parser fails', async () => {
    const updateInboundStatus = vi.fn().mockResolvedValue(undefined);
    const { service } = makeIngestService({
      parseInbound: vi.fn().mockResolvedValue({
        ok: false,
        reason: 'DEBIT_OR_NON_CREDIT_MESSAGE',
      }),
      updateInboundStatus,
    });

    const res = await service.ingestMessage(deviceCtx, baseInput);
    expect(res.match_status).toBe('invalid');
    expect(updateInboundStatus).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        matchStatus: 'invalid',
        failureReason: 'DEBIT_OR_NON_CREDIT_MESSAGE',
      }),
    );
  });

  it('passes parsed cardLast4 for cross-card disambiguation and binds matched order cardId', async () => {
    const lockCandidateOrders = vi.fn().mockResolvedValue([
      {
        id: 'ord-card2',
        merchantId: 'merch-1',
        cardId: 'card-2-ending-7812',
        merchantOrderRef: 'INV-2',
        baseAmountRial: 10000n,
        code: 45,
        totalAmountRial: 10045n,
        status: 'pending',
      },
    ]);
    const updateInboundStatus = vi.fn().mockResolvedValue(undefined);
    const { service } = makeIngestService({
      parseInbound: vi.fn().mockResolvedValue({
        ok: true,
        parsed: {
          bankCode: 'melli',
          patternId: 'pat-1',
          patternVersion: 1,
          amountRial: 10045,
          cardLast4: '7812',
          rawAmountText: '10,045',
          amountUnit: 'rial',
        },
      }),
      lockCandidateOrders,
      updateInboundStatus,
    });

    const res = await service.ingestMessage(deviceCtx, {
      ...baseInput,
      body: 'بانک ملی ایران\nواریز به کارت *7812\nمبلغ: 10,045 ریال',
    });

    expect(res.match).toBe(true);
    expect(res.order_id).toBe('ord-card2');
    expect(lockCandidateOrders).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        cardId: 'card-1',
        cardLast4: '7812',
      }),
    );
    expect(updateInboundStatus).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        cardId: 'card-2-ending-7812',
        matchedOrderId: 'ord-card2',
      }),
    );
  });

  const adminCtx: AdminAuthContext = {
    userId: 'admin-1',
    email: 'admin@resid.local',
    memberships: [{ merchantId: 'merch-1', role: 'owner' }],
  };

  it('replays previously invalid inbound with updated pattern, confirms order, enqueues webhook, and audits', async () => {
    const storedInbound = {
      id: 'inb-replay-1',
      merchantId: 'merch-1',
      deviceId: 'dev-1',
      cardId: 'card-1',
      source: 'sms' as const,
      dedupeHash: 'hash-1',
      sender: 'BankMelli',
      packageName: null,
      body: 'بانک ملی ایران\nواریز به کارت *1234\nمبلغ: ۱۰,۰۴۵ ریال',
      bankTs: new Date(),
      receivedAt: new Date(),
      parsed: null,
      matchStatus: 'invalid' as const,
      matchedOrderId: null,
      failureReason: 'NO_PATTERN_MATCHED',
    };

    const markOrderPaid = vi.fn().mockResolvedValue({ id: 'ord-99' });
    const updateInboundStatus = vi.fn().mockResolvedValue(undefined);
    const { service, queue, audit, bankPatterns } = makeIngestService({
      lockInboundById: vi.fn().mockResolvedValue(storedInbound),
      lockCandidateOrders: vi.fn().mockResolvedValue([
        {
          id: 'ord-99',
          merchantId: 'merch-1',
          cardId: 'card-1',
          merchantOrderRef: 'INV-99',
          baseAmountRial: 10000n,
          code: 45,
          totalAmountRial: 10045n,
          status: 'pending',
        },
      ]),
      markOrderPaid,
      updateInboundStatus,
    });

    const res = await service.replayInbound(adminCtx, 'inb-replay-1', '127.0.0.1');

    expect(res.replayed).toBe(true);
    expect(res.match).toBe(true);
    expect(res.order_id).toBe('ord-99');
    expect(bankPatterns.parseInbound).toHaveBeenCalledWith(
      expect.objectContaining({ forceReload: true }),
    );
    expect(markOrderPaid).toHaveBeenCalledTimes(1);
    expect(queue.enqueueWebhookDelivery).toHaveBeenCalledWith('del-1');
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'inbound.replay',
        entityId: 'inb-replay-1',
      }),
    );
  });

  it('exports raw inbound payload for disputes and writes inbound.raw_export audit log (E2)', async () => {
    const storedInbound = {
      id: 'inb-raw-1',
      merchantId: 'merch-1',
      deviceId: 'dev-1',
      cardId: 'card-1',
      source: 'sms' as const,
      dedupeHash: 'hash-raw',
      sender: 'BankMelli',
      packageName: null,
      body: 'متن خام پیامک بانکی برای پیگیری',
      bankTs: new Date('2026-12-06T12:00:00.000Z'),
      receivedAt: new Date('2026-12-06T12:00:02.000Z'),
      parsed: null,
      matchStatus: 'unmatched' as const,
      matchedOrderId: null,
      failureReason: 'NO_MATCHING_PENDING_ORDER',
    };

    const { service, audit } = makeIngestService({
      findById: vi.fn().mockResolvedValue(storedInbound),
    });

    const raw = await service.getRawInbound(adminCtx, 'inb-raw-1', '10.0.0.2');
    expect(raw.body).toBe(storedInbound.body);
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'inbound.raw_export',
        entityId: 'inb-raw-1',
        ip: '10.0.0.2',
      }),
    );
  });
});
