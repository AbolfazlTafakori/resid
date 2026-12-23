import { describe, expect, it, vi } from 'vitest';
import type { MetricsService } from '../../src/common/metrics/metrics.service';
import { TenancyService } from '../../src/common/tenancy/tenancy.service';
import type { AppConfigService } from '../../src/common/config/app-config.service';
import type { AdminAuthContext, DeviceAuthContext } from '../../src/common/types/auth.types';
import type { AuditService } from '../../src/modules/audit/audit.service';
import type { BankPatternsService } from '../../src/modules/bank-patterns/bank-patterns.service';
import type { DbTx, IngestRepository } from '../../src/modules/ingest/ingest.repository';
import { IngestService } from '../../src/modules/ingest/ingest.service';
import { isSameDeposit, isOnSameCard } from '../../src/modules/ingest/duplicate-deposit';
import { explainOrder, explainUnmatched } from '../../src/modules/ingest/explain-unmatched';
import {
  effectiveBankTime,
  isUntrustedSender,
  requiresManualReview,
  selectCandidates,
} from '../../src/modules/ingest/match-decision';
import { canonicalSender } from '../../src/modules/ingest/sender-identity';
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
  findPendingOrdersOnCardsOf?: IngestRepository['findPendingOrdersOnCardsOf'];
  lockReversiblePaidOrder?: IngestRepository['lockReversiblePaidOrder'];
  markOrderReversed?: IngestRepository['markOrderReversed'];
  reverseLinkedPaymentLinkInTx?: IngestRepository['reverseLinkedPaymentLinkInTx'];
  parseInbound?: BankPatternsService['parseInbound'];
  parseReversal?: BankPatternsService['parseReversal'];
  isRegisteredSender?: BankPatternsService['isRegisteredSender'];
  findMerchantCards?: IngestRepository['findMerchantCards'];
  findDeviceMerchantIds?: IngestRepository['findDeviceMerchantIds'];
  findCardsOfMerchants?: IngestRepository['findCardsOfMerchants'];
  findCardMerchantId?: IngestRepository['findCardMerchantId'];
  findMatchedDeposits?: IngestRepository['findMatchedDeposits'];
  findOrdersForExplanation?: IngestRepository['findOrdersForExplanation'];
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
    lockDepositKey: vi.fn().mockResolvedValue(undefined),
    lockDepositKeys: vi.fn().mockResolvedValue(undefined),
    findMerchantCards: overrides.findMerchantCards ?? vi.fn().mockResolvedValue([]),
    // A phone carrying one shop, which is what these tests describe: the set is just its own shop,
    // and the cards come from the same fake as before, so every existing expectation still holds.
    findDeviceMerchantIds:
      overrides.findDeviceMerchantIds ??
      vi.fn().mockImplementation(async (_tx: DbTx, _deviceId: string, home: string) => [home]),
    findCardsOfMerchants:
      overrides.findCardsOfMerchants ??
      vi.fn().mockImplementation(async (tx: DbTx) => repo.findMerchantCards(tx, 'merch-1')),
    findCardMerchantId: overrides.findCardMerchantId ?? vi.fn().mockResolvedValue(null),
    findMatchedDeposits: overrides.findMatchedDeposits ?? vi.fn().mockResolvedValue([]),
    findOrdersForExplanation: overrides.findOrdersForExplanation ?? vi.fn().mockResolvedValue([]),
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
    findDeviceMerchantId: vi.fn().mockResolvedValue('merch-1'),
    findPendingOrdersOnCardsOf: overrides.findPendingOrdersOnCardsOf ?? vi.fn().mockResolvedValue([]),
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
    isRegisteredSender: overrides.isRegisteredSender ?? vi.fn().mockReturnValue(false),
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
      failure_reason: null,
      transaction_kind: null,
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
      failure_reason: null,
      transaction_kind: null,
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
      findMerchantCards: vi.fn().mockResolvedValue([
        {
          id: 'card-2-ending-7812',
          bankCode: 'melli',
          cardNumberMasked: '6037-99**-****-7812',
          accountNumber: null,
          sheba: '',
          status: 'active',
        },
      ]),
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
        cardIds: ['card-2-ending-7812'],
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

  const openOrder = {
    id: 'ord-1',
    merchantId: 'merch-1',
    cardId: 'card-1',
    merchantOrderRef: 'INV-1',
    baseAmountRial: 10000n,
    code: 45,
    totalAmountRial: 10045n,
    status: 'pending',
    expiresAt: new Date(Date.now() + 600_000),
  };
  const priorDeposit = {
    orderId: 'ord-paid',
    cardId: 'card-1',
    deviceId: 'dev-id-1',
    source: 'notification' as const,
    body: 'واریز 10,045 ریال',
    reference: null,
  };

  it('ignores the second report of a matched deposit without alerting or paying', async () => {
    const markOrderPaid = vi.fn();
    const updateInboundStatus = vi.fn().mockResolvedValue(undefined);
    const { service, queue } = makeIngestService({
      findMatchedDeposits: vi.fn().mockResolvedValue([priorDeposit]),
      lockCandidateOrders: vi.fn().mockResolvedValue([openOrder]),
      markOrderPaid,
      updateInboundStatus,
    });

    const res = await service.ingestMessage(deviceCtx, baseInput);

    expect(res).toMatchObject({
      match: false,
      match_status: 'ignored',
      order_id: 'ord-paid',
      failure_reason: 'DUPLICATE_NOTIFICATION',
    });
    expect(markOrderPaid).not.toHaveBeenCalled();
    expect(queue.enqueueAdminNotification).not.toHaveBeenCalled();
  });

  it('flags a second identical-source transfer with no open order as a double payment', async () => {
    const { service } = makeIngestService({
      findMatchedDeposits: vi
        .fn()
        .mockResolvedValue([{ ...priorDeposit, source: 'sms', body: 'another text' }]),
    });

    const res = await service.ingestMessage(deviceCtx, baseInput);

    expect(res).toMatchObject({
      match_status: 'unmatched',
      failure_reason: 'POSSIBLE_DOUBLE_PAYMENT',
    });
  });

  it('never auto-confirms a deposit texted from an unregistered mobile number', async () => {
    const markOrderPaid = vi.fn();
    const updateInboundStatus = vi.fn().mockResolvedValue(undefined);
    const { service } = makeIngestService({
      lockCandidateOrders: vi.fn().mockResolvedValue([openOrder]),
      markOrderPaid,
      updateInboundStatus,
    });

    const res = await service.ingestMessage(deviceCtx, { ...baseInput, sender: '+989121234567' });

    expect(res.failure_reason).toBe('UNTRUSTED_SENDER');
    expect(markOrderPaid).not.toHaveBeenCalled();
    expect(updateInboundStatus).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ parsed: parsedOk.parsed }),
    );
  });

  it('does not let a personal-number message reverse a paid order', async () => {
    const markOrderReversed = vi.fn();
    const { service } = makeIngestService({
      parseInbound: vi.fn().mockResolvedValue({ ok: false, reason: 'REVERSAL_OR_FAILED_MESSAGE' }),
      parseReversal: vi.fn().mockResolvedValue({ ok: true, amountRial: 10045, bankCode: 'melli' }),
      lockReversiblePaidOrder: vi.fn().mockResolvedValue(openOrder),
      markOrderReversed,
    });

    const res = await service.ingestMessage(deviceCtx, { ...baseInput, sender: '09121234567' });

    expect(res).toMatchObject({ match_status: 'invalid', failure_reason: 'UNTRUSTED_SENDER' });
    expect(markOrderReversed).not.toHaveBeenCalled();
  });

  it('leaves a manual-policy transaction kind for a human', async () => {
    const markOrderPaid = vi.fn();
    const { service } = makeIngestService({
      parseInbound: vi.fn().mockResolvedValue({
        ok: true,
        parsed: { ...parsedOk.parsed, transactionKind: 'interest' },
      }),
      lockCandidateOrders: vi.fn().mockResolvedValue([openOrder]),
      markOrderPaid,
    });

    const res = await service.ingestMessage(deviceCtx, baseInput);

    expect(res).toMatchObject({
      failure_reason: 'MANUAL_REVIEW_KIND',
      transaction_kind: 'interest',
    });
    expect(markOrderPaid).not.toHaveBeenCalled();
  });

  it('confirms a cooling order relayed late but paid before expiry', async () => {
    const markOrderPaid = vi.fn().mockResolvedValue({ id: 'ord-1' });
    const { service } = makeIngestService({
      lockCandidateOrders: vi
        .fn()
        .mockResolvedValue([
          { ...openOrder, status: 'cooling', expiresAt: new Date(Date.now() - 60_000) },
        ]),
      markOrderPaid,
    });

    const res = await service.ingestMessage(deviceCtx, {
      ...baseInput,
      bank_ts: new Date(Date.now() - 120_000).toISOString(),
    });

    expect(res.match).toBe(true);
    expect(markOrderPaid).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ fromStatus: 'cooling' }),
    );
  });

  it('matches with the receipt time when the SMSC clock runs ahead', async () => {
    const lockCandidateOrders = vi
      .fn<IngestRepository['lockCandidateOrders']>()
      .mockResolvedValue([]);
    const { service } = makeIngestService({ lockCandidateOrders });
    const before = Date.now();

    await service.ingestMessage(deviceCtx, {
      ...baseInput,
      bank_ts: new Date(before + 3_600_000).toISOString(),
    });

    const paymentTimeIso = lockCandidateOrders.mock.calls[0]?.[1].paymentTimeIso ?? '';
    expect(Date.parse(paymentTimeIso)).toBeLessThanOrEqual(Date.now());
    expect(Date.parse(paymentTimeIso)).toBeGreaterThanOrEqual(before);
  });

  it('returns a reversed inbound unchanged on replay', async () => {
    const { service, bankPatterns } = makeIngestService({
      lockInboundById: vi.fn().mockResolvedValue({
        id: 'inb-rev',
        merchantId: 'merch-1',
        matchStatus: 'reversed',
        matchedOrderId: 'ord-1',
        parsed: null,
      }),
    });

    const res = await service.replayInbound(adminCtx, 'inb-rev', '127.0.0.1');

    expect(res).toMatchObject({ replayed: false, match_status: 'reversed', order_id: 'ord-1' });
    expect(bankPatterns.parseInbound).not.toHaveBeenCalled();
  });
  // One phone standing next to the accounts of two shops. Which shop a deposit belongs to is settled by
  // the card the message names, never by the phone — so the phone carrying both is not a way for one
  // shop's money to land in the other's till.
  describe('A relay phone carrying several shops', () => {
    const twoShops = {
      findDeviceMerchantIds: vi.fn().mockResolvedValue(['merch-1', 'merch-2']),
      findCardsOfMerchants: vi.fn().mockResolvedValue([
        {
          id: 'card-of-shop-1',
          bankCode: 'melli',
          cardNumberMasked: '6037-99**-****-1111',
          accountNumber: null,
          sheba: '',
          status: 'active' as const,
        },
        {
          id: 'card-of-shop-2',
          bankCode: 'melli',
          cardNumberMasked: '6037-99**-****-2222',
          accountNumber: null,
          sheba: '',
          status: 'active' as const,
        },
      ]),
    };

    function melliFor(cardLast4: string) {
      return vi.fn().mockResolvedValue({
        ok: true,
        parsed: {
          bankCode: 'melli',
          patternId: 'pat-1',
          patternVersion: 1,
          amountRial: 10045,
          cardLast4,
          rawAmountText: '10,045',
          amountUnit: 'rial',
        },
      });
    }

    it('pays the order of the shop whose card the message names, not the phone\'s own shop', async () => {
      const lockCandidateOrders = vi.fn().mockResolvedValue([
        {
          id: 'ord-of-shop-2',
          merchantId: 'merch-2',
          cardId: 'card-of-shop-2',
          baseAmountRial: 10000n,
          code: 45,
          totalAmountRial: 10045n,
          status: 'pending',
        },
      ]);
      const { service } = makeIngestService({
        ...twoShops,
        parseInbound: melliFor('2222'),
        lockCandidateOrders,
      });

      const res = await service.ingestMessage(deviceCtx, {
        ...baseInput,
        body: 'بانک ملی ایران\nواریز به کارت *2222\nمبلغ: 10,045 ریال',
      });

      expect(res.match).toBe(true);
      expect(res.order_id).toBe('ord-of-shop-2');
      // Only the second shop's card was ever considered, so the first shop's orders could not be paid.
      expect(lockCandidateOrders).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ cardIds: ['card-of-shop-2'] }),
      );
    });

    it('takes a lock for every shop it carries, so two messages of one amount are settled in turn', async () => {
      const { service, repo } = makeIngestService({ ...twoShops, parseInbound: melliFor('1111') });

      await service.ingestMessage(deviceCtx, {
        ...baseInput,
        body: 'بانک ملی ایران\nواریز به کارت *1111\nمبلغ: 10,045 ریال',
      });

      expect(repo.lockDepositKeys).toHaveBeenCalledWith(expect.anything(), ['merch-1', 'merch-2'], 10045n);
    });

    // Every phone in the field today carries one shop. None of them may change behaviour because this
    // feature exists — above all not a shop whose card is shared, whose stray deposits would otherwise
    // be re-filed under the card's owner.
    it('leaves a phone with a single shop filing exactly as it did before', async () => {
      const updateInboundStatus = vi.fn().mockResolvedValue(undefined);
      const findCardMerchantId = vi.fn().mockResolvedValue('owner-of-the-shared-card');
      const { service } = makeIngestService({
        parseInbound: melliFor('1111'),
        findMerchantCards: vi.fn().mockResolvedValue([
          {
            id: 'a-shared-card',
            bankCode: 'melli',
            cardNumberMasked: '6037-99**-****-1111',
            accountNumber: null,
            sheba: '',
            status: 'active' as const,
          },
        ]),
        lockCandidateOrders: vi.fn().mockResolvedValue([]),
        findCardMerchantId,
        updateInboundStatus,
      });

      await service.ingestMessage(deviceCtx, {
        ...baseInput,
        body: 'بانک ملی ایران\nواریز به کارت *1111\nمبلغ: 10,045 ریال',
      });

      expect(findCardMerchantId).not.toHaveBeenCalled();
      expect(updateInboundStatus).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ merchantId: undefined }),
      );
    });

    it('files a deposit nobody claimed under the shop that owns the account it landed in', async () => {
      const updateInboundStatus = vi.fn().mockResolvedValue(undefined);
      const { service } = makeIngestService({
        ...twoShops,
        parseInbound: melliFor('2222'),
        lockCandidateOrders: vi.fn().mockResolvedValue([]),
        findCardMerchantId: vi.fn().mockResolvedValue('merch-2'),
        updateInboundStatus,
      });

      const res = await service.ingestMessage(deviceCtx, {
        ...baseInput,
        body: 'بانک ملی ایران\nواریز به کارت *2222\nمبلغ: 10,045 ریال',
      });

      expect(res.match).toBe(false);
      expect(updateInboundStatus).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ merchantId: 'merch-2', cardId: 'card-of-shop-2' }),
      );
    });
  });
});

describe('matching decision helpers', () => {
  const sms = { source: 'sms' as const, body: 'واریز 10,045' };
  const now = new Date('2026-12-06T12:00:00Z');
  const minutes = (value: number) => new Date(now.getTime() + value * 60_000);

  it('recognises a second report of one deposit', () => {
    expect(isSameDeposit(sms, { ...sms, source: 'notification' })).toBe(true);
    expect(isSameDeposit({ ...sms, reference: '7' }, { ...sms, body: 'x', reference: '7' })).toBe(true);
    expect(isSameDeposit(sms, sms)).toBe(false);
    expect(isSameDeposit(sms, { ...sms, body: 'other' })).toBe(false);
    const withBalance = { source: 'sms' as const, body: 'واریز 10,045\nمانده: 90,000' };
    expect(isSameDeposit(withBalance, { ...withBalance, body: 'واریز  10,045 مانده: ۹۰,۰۰۰' })).toBe(true);
    const push = { source: 'notification' as const, body: 'واریز 10,045' };
    expect(isSameDeposit(push, push)).toBe(true);
  });

  it('compares only deposits of the same card, or card-less reports of the same phone', () => {
    const prior = { ...sms, orderId: 'o', merchantId: 'merch-1', cardId: 'card-2', deviceId: 'dev-1' };
    const incoming = { cardId: 'card-1', deviceId: 'dev-1', namesCard: true };
    expect(isOnSameCard(prior, incoming)).toBe(false);
    expect(isOnSameCard(prior, { ...incoming, namesCard: false })).toBe(true);
    expect(isOnSameCard(prior, { ...incoming, cardId: 'card-2' })).toBe(true);
  });

  it('trusts banks, apps and registered numbers only', () => {
    const none = () => false;
    expect(isUntrustedSender({ source: 'sms', sender: '09121234567' }, none)).toBe(true);
    expect(isUntrustedSender({ source: 'sms', sender: '09121234567' }, () => true)).toBe(false);
    expect(isUntrustedSender({ source: 'sms', sender: 'BankMelli' }, none)).toBe(false);
    expect(isUntrustedSender({ source: 'notification', sender: '09121234567' }, none)).toBe(false);
    expect(canonicalSender('+98 912 123 4567')).toBe(canonicalSender('09121234567'));
    expect(canonicalSender('989121234567')).toBe('09121234567');
    expect(canonicalSender(' BankMelli ')).toBe('bankmelli');
  });

  it('applies the kind policy and treats a missing kind as a deposit', () => {
    expect(requiresManualReview(parsedOk.parsed)).toBe(false);
    expect(requiresManualReview({ ...parsedOk.parsed, transactionKind: 'payroll_or_loan' })).toBe(true);
    expect(requiresManualReview({ ...parsedOk.parsed, transactionKind: 'card_transfer' })).toBe(false);
  });

  it('prefers pending orders and accepts cooling ones only for on-time money', () => {
    const cooling = { status: 'cooling', expiresAt: now };
    const pending = { status: 'pending', expiresAt: now };
    expect(selectCandidates([cooling, pending], now, true)).toEqual([pending]);
    expect(selectCandidates([cooling], now, true)).toEqual([cooling]);
    expect(selectCandidates([cooling], minutes(1), true)).toEqual([]);
    expect(selectCandidates([cooling], now, false)).toEqual([]);
    expect(effectiveBankTime(minutes(5), now)).toEqual(now);
    expect(effectiveBankTime(minutes(-5), now)).toEqual(minutes(-5));
  });

  it('explains an unmatched amount by priority', () => {
    const order = {
      status: 'expired',
      baseAmountRial: 10000n,
      totalAmountRial: 10045n,
      reservedAt: minutes(-60),
      expiresAt: minutes(-45),
      paidAt: null,
      updatedAt: minutes(-30),
    };
    const payment = { amountRial: 10045n, paymentTime: now, graceMinutes: 5 };
    const cancelled = { ...order, status: 'cancelled' };
    const paid = { ...order, status: 'paid', paidAt: minutes(-5) };
    const rounded = { ...order, status: 'pending', totalAmountRial: 10090n, baseAmountRial: 10045n };

    expect(explainUnmatched([rounded, cancelled, paid, order], payment)).toBe('LATE_PAYMENT');
    expect(explainUnmatched([rounded, cancelled, paid], payment)).toBe('POSSIBLE_DOUBLE_PAYMENT');
    expect(explainUnmatched([rounded, cancelled], payment)).toBe('ORDER_CANCELLED');
    expect(explainUnmatched([rounded], payment)).toBe('ROUNDED_AMOUNT');
    expect(explainUnmatched([], payment)).toBe('NO_MATCHING_PENDING_ORDER');
    expect(explainOrder({ ...paid, paidAt: minutes(-20) }, payment)).toBeNull();
    expect(explainOrder({ ...order, expiresAt: minutes(-25 * 60) }, payment)).toBeNull();
    expect(explainOrder({ ...order, reservedAt: minutes(10) }, payment)).toBeNull();
  });
});
