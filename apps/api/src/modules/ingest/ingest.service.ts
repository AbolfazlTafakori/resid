import { HttpStatus, Injectable } from '@nestjs/common';
import { paymentLinks } from '@resid/db';
import {
  bigIntRialToSafeNumber,
  ERROR_CODES,
  type IngestMessageInput,
  type MerchantSettings,
  type FailureReason,
  type ParsedInboundData,
  type Rial,
  toRial,
  type TransactionKind,
} from '@resid/shared';
import { computeInboundDedupeHash } from '@resid/shared/server';
import { and, eq, inArray } from 'drizzle-orm';
import { AppConfigService } from '../../common/config/app-config.service';
import { AppProblemException } from '../../common/errors/problem.exception';
import { recordOutboxEventInTx } from '../../common/events/outbox-event.util';
import { patchRequestContext } from '../../common/logger/request-context';
import { buildOrderPaidWebhookPayload } from '../../common/orders/order-paid-webhook.util';
import { TenancyService } from '../../common/tenancy/tenancy.service';
import type { AdminAuthContext, DeviceAuthContext } from '../../common/types/auth.types';
import { OrderEffectsService } from '../../worker/order-effects.service';
import { AuditService } from '../audit/audit.service';
import { BankPatternsService } from '../bank-patterns/bank-patterns.service';
import { isOnSameCard, isSameDeposit } from './duplicate-deposit';
import { EXPLAIN_LOOKBACK_MS, explainUnmatched } from './explain-unmatched';
import type { InboundQueryInput, IngestResponseDto } from './ingest.dto';
import { type DbTx, IngestRepository } from './ingest.repository';
import {
  effectiveBankTime,
  isUntrustedSender,
  requiresManualReview,
  selectCandidates,
} from './match-decision';
import { type ReceivingCards, resolveReceivingCards } from './receiving-cards';

interface IngestTxResult {
  response: IngestResponseDto;
  deliveryIdToEnqueue: string | null;
  outboxDeliveryIds: string[];
  paidPaymentLinkPublicId: string | null;
  paidLinkStatus?: 'paid' | 'paid_review' | 'reversed';
  unmatchedNotification: { merchantId: string; entityId: string; summary: string } | null;
}

/** One parsed incoming credit, from either a live ingest or an admin replay. */
interface CreditToMatch {
  tx: DbTx;
  inboundId: string;
  merchantId: string;
  deviceId: string;
  cardId: string | null;
  source: 'sms' | 'notification';
  sender: string;
  body: string;
  paymentTime: Date;
  parsed: ParsedInboundData;
  /** Every shop this phone relays for. One entry is the ordinary case: a phone with a single shop. */
  carriedMerchantIds?: string[];
}

interface UnsettledCredit {
  matched: false;
  matchStatus: 'unmatched' | 'ignored';
  failureReason: FailureReason;
  orderId: string | null;
  candidatesCount: number;
  /** The shop whose account the message was about, when the message said. */
  merchantId?: string;
}

type MatchOutcome =
  | {
      matched: true;
      matchStatus: 'matched';
      failureReason: null;
      orderId: string;
      deliveryIdToEnqueue: string | null;
      outboxDeliveryIds: string[];
      paidPaymentLinkPublicId: string | null;
      targetStatus: 'paid' | 'paid_review';
    }
  | UnsettledCredit;

function resolveEffectiveAutoConfirmLimit(
  planLimit: bigint | null,
  settings: MerchantSettings,
): bigint | null {
  const settingLimit =
    typeof settings.maxAutoConfirmRial === 'number' && settings.maxAutoConfirmRial > 0
      ? BigInt(settings.maxAutoConfirmRial)
      : null;
  if (planLimit !== null && settingLimit !== null) {
    return planLimit < settingLimit ? planLimit : settingLimit;
  }
  return planLimit ?? settingLimit;
}

/** Null when the message can be about several cards, or about none of them. */
function onlyCard({ cardIds }: ReceivingCards): string | null {
  return cardIds.length === 1 ? (cardIds[0] ?? null) : null;
}

@Injectable()
export class IngestService {
  // Ingest coordinates six independent collaborators. Keeping them explicit preserves Nest's
  // dependency graph and makes each side effect mockable in the unit and integration suites.
  // eslint-disable-next-line max-params
  constructor(
    private readonly repo: IngestRepository,
    private readonly bankPatterns: BankPatternsService,
    private readonly effects: OrderEffectsService,
    private readonly tenancy: TenancyService,
    private readonly audit: AuditService,
    private readonly config: AppConfigService,
  ) {}

  private async resolvePaymentLinkPaidInTx(params: {
    tx: DbTx;
    order: Awaited<ReturnType<IngestRepository['lockCandidateOrders']>>[number];
    merchantId: string;
    inboundSource: 'sms' | 'notification';
    paidAt: Date;
    targetStatus: 'paid' | 'paid_review';
    fromStatus: 'pending' | 'cooling';
  }): Promise<{ publicId: string | null; outboxDeliveryIds: string[] }> {
    const dbTx = params.tx as unknown as {
      update?: typeof params.tx.update;
    };
    if (typeof dbTx.update !== 'function') {
      return { publicId: null, outboxDeliveryIds: [] };
    }
    const updatedLinks = await params.tx
      .update(paymentLinks)
      .set({
        status: params.targetStatus,
        paidAt: params.paidAt,
        inboundSource: params.inboundSource,
        expiredAt: null,
        updatedAt: params.paidAt,
      })
      .where(
        and(
          eq(paymentLinks.orderId, params.order.id),
          // A cooling order's link has already been expired by the sweep.
          inArray(
            paymentLinks.status,
            params.fromStatus === 'cooling' ? ['pending', 'expired'] : ['pending'],
          ),
        ),
      )
      .returning({ publicId: paymentLinks.publicId, orderRef: paymentLinks.orderRef });

    const pl = updatedLinks[0];
    if (!pl) {
      return { publicId: null, outboxDeliveryIds: [] };
    }
    const outbox = await recordOutboxEventInTx(params.tx, {
      merchantId: params.merchantId,
      paymentLinkId: pl.publicId,
      orderId: params.order.id,
      event: params.targetStatus === 'paid_review' ? 'payment_link.paid_review' : 'payment_link.paid',
      createdAt: params.paidAt,
      data: {
        payment_link_id: pl.publicId,
        order_ref: pl.orderRef,
        total_rial: bigIntRialToSafeNumber(params.order.totalAmountRial),
        status: params.targetStatus,
        paid_at: params.paidAt.toISOString(),
        inbound_source: params.inboundSource,
      },
    });
    return { publicId: pl.publicId, outboxDeliveryIds: outbox.deliveryIds };
  }

  private async maybeCreateLegacyPaidWebhookInTx(params: {
    tx: DbTx;
    inboundId: string;
    merchantId: string;
    paidAt: Date;
    order: Awaited<ReturnType<IngestRepository['lockCandidateOrders']>>[number];
  }): Promise<string | null> {
    const webhookUrl = await this.repo.findMerchantWebhookUrl(params.tx, params.merchantId);
    if (!webhookUrl) return null;
    const delivery = await this.repo.createWebhookDelivery(params.tx, {
      merchantId: params.merchantId,
      orderId: params.order.id,
      event: 'order.paid',
      payload: buildOrderPaidWebhookPayload({
        order: params.order,
        inboundId: params.inboundId,
        paidAt: params.paidAt,
      }),
    });
    return delivery?.id ?? null;
  }

  private async resolveTargetMatchStatus(
    tx: DbTx,
    merchantId: string,
    totalAmountRial: bigint,
  ): Promise<'paid' | 'paid_review'> {
    const limits = await this.repo.findAutoConfirmLimits(tx, merchantId);
    const effectiveLimit = resolveEffectiveAutoConfirmLimit(limits.planLimit, limits.settings);
    return effectiveLimit !== null && totalAmountRial > effectiveLimit ? 'paid_review' : 'paid';
  }

  private async emitMatchedEffectsInTx(params: {
    tx: DbTx;
    inboundId: string;
    merchantId: string;
    inboundSource: 'sms' | 'notification';
    paidAt: Date;
    targetStatus: 'paid' | 'paid_review';
    fromStatus: 'pending' | 'cooling';
    order: Awaited<ReturnType<IngestRepository['lockCandidateOrders']>>[number];
  }) {
    const plOutcome = await this.resolvePaymentLinkPaidInTx({
      tx: params.tx,
      order: params.order,
      merchantId: params.merchantId,
      inboundSource: params.inboundSource,
      paidAt: params.paidAt,
      targetStatus: params.targetStatus,
      fromStatus: params.fromStatus,
    });
    if (params.targetStatus === 'paid_review') {
      await this.repo.insertPaidReviewAlertInTx(params.tx, {
        merchantId: params.merchantId,
        orderId: params.order.id,
        orderRef: params.order.merchantOrderRef,
        totalAmountRial: params.order.totalAmountRial,
      });
      return {
        deliveryIdToEnqueue: null,
        outboxDeliveryIds: plOutcome.outboxDeliveryIds,
        paidPaymentLinkPublicId: plOutcome.publicId,
        targetStatus: params.targetStatus,
      };
    }
    const deliveryIdToEnqueue = await this.maybeCreateLegacyPaidWebhookInTx({
      tx: params.tx,
      inboundId: params.inboundId,
      merchantId: params.merchantId,
      paidAt: params.paidAt,
      order: params.order,
    });
    return {
      deliveryIdToEnqueue,
      outboxDeliveryIds: plOutcome.outboxDeliveryIds,
      paidPaymentLinkPublicId: plOutcome.publicId,
      targetStatus: params.targetStatus,
    };
  }

  private async recordMatchedOrderInTx(params: {
    tx: DbTx;
    inboundId: string;
    merchantId: string;
    inboundSource: 'sms' | 'notification';
    parsed: ParsedInboundData;
    order: Awaited<ReturnType<IngestRepository['lockCandidateOrders']>>[number];
  }) {
    const paidAt = new Date();
    const fromStatus = params.order.status === 'cooling' ? 'cooling' : 'pending';
    const targetStatus = await this.resolveTargetMatchStatus(
      params.tx,
      params.merchantId,
      params.order.totalAmountRial,
    );
    const updatedOrder = await this.repo.markOrderPaid(params.tx, {
      orderId: params.order.id,
      merchantId: params.merchantId,
      inboundId: params.inboundId,
      paidAt,
      targetStatus,
      fromStatus,
    });
    if (!updatedOrder) {
      throw new AppProblemException({
        status: HttpStatus.CONFLICT,
        code: ERROR_CODES.ORDER_NOT_PENDING,
        title: 'Order Already Resolved',
        detail: 'Order transitioned out of pending status concurrently',
      });
    }
    await this.repo.updateInboundStatus(params.tx, {
      inboundId: params.inboundId,
      matchStatus: 'matched',
      parsed: params.parsed,
      matchedOrderId: params.order.id,
      cardId: params.order.cardId,
      merchantId: params.merchantId,
      failureReason: null,
    });
    patchRequestContext({ orderId: params.order.id });
    return this.emitMatchedEffectsInTx({
      tx: params.tx,
      inboundId: params.inboundId,
      merchantId: params.merchantId,
      inboundSource: params.inboundSource,
      paidAt,
      targetStatus,
      fromStatus,
      order: params.order,
    });
  }

  private async findDepositsOnSameCard(
    credit: CreditToMatch,
    amountRial: Rial,
    receiving: ReceivingCards,
  ) {
    const deposits = await this.repo.findMatchedDeposits(credit.tx, {
      merchantId: credit.merchantId,
      excludeInboundId: credit.inboundId,
      amountRial,
      paymentTimeIso: credit.paymentTime.toISOString(),
    });
    const incoming = {
      deviceId: credit.deviceId,
      namesCard: receiving.identified || Boolean(credit.parsed.cardLast4),
    };
    const cardIds = receiving.cardIds.length > 0 ? receiving.cardIds : [null];
    return deposits.filter((deposit) =>
      cardIds.some((cardId) => isOnSameCard(deposit, { ...incoming, cardId })),
    );
  }

  private rejectBeforeMatching(
    credit: CreditToMatch,
    receiving: ReceivingCards,
  ): FailureReason | null {
    const isRegistered = (sender: string) => this.bankPatterns.isRegisteredSender(sender);
    if (isUntrustedSender(credit, isRegistered)) return 'UNTRUSTED_SENDER';
    if (receiving.cardIds.length === 0) return 'UNKNOWN_ACCOUNT';
    return requiresManualReview(credit.parsed) ? 'MANUAL_REVIEW_KIND' : null;
  }

  private async explainNoCandidate(
    credit: CreditToMatch,
    amountRial: Rial,
    cardIds: string[],
  ): Promise<FailureReason> {
    const orders = await this.repo.findOrdersForExplanation(credit.tx, {
      cardIds,
      amountRial,
      since: new Date(credit.paymentTime.getTime() - EXPLAIN_LOOKBACK_MS),
    });
    return explainUnmatched(orders, {
      amountRial,
      paymentTime: credit.paymentTime,
      graceMinutes: this.config.env.MATCH_WINDOW_GRACE_MINUTES,
    });
  }

  private async closeWithoutOrder(
    credit: CreditToMatch,
    receiving: ReceivingCards,
    outcome: Omit<UnsettledCredit, 'matched'>,
    merchantId?: string,
  ): Promise<UnsettledCredit> {
    const identifiedCardId = receiving.identified ? onlyCard(receiving) : null;
    // A phone carrying several shops raises a question a phone with one shop never had: a deposit
    // nobody claimed belongs to whoever owns the account it landed in, and that is the shop that has
    // to see it — not whichever shop the phone happens to be paired with. Asked only of a phone that
    // carries more than one, so every phone already in the field is left exactly as it was; a shop on
    // a card it shares with another would otherwise find its stray deposits moved to the card's owner.
    const carriesSeveralShops = (credit.carriedMerchantIds?.length ?? 1) > 1;
    const filedUnder =
      merchantId ??
      (carriesSeveralShops && identifiedCardId
        ? ((await this.repo.findCardMerchantId(credit.tx, identifiedCardId)) ?? undefined)
        : undefined);
    await this.repo.updateInboundStatus(credit.tx, {
      inboundId: credit.inboundId,
      matchStatus: outcome.matchStatus,
      parsed: credit.parsed,
      matchedOrderId: outcome.orderId,
      ...(identifiedCardId ? { cardId: identifiedCardId } : {}),
      merchantId: filedUnder,
      failureReason: outcome.failureReason,
    });
    return { matched: false, ...outcome, merchantId: filedUnder };
  }

  private async applyCandidatesInTx(credit: CreditToMatch): Promise<MatchOutcome> {
    const amountRial: Rial = toRial(credit.parsed.amountRial);
    // Every shop this phone carries, not just the one it was paired with: it stands next to a set of
    // bank accounts, and which shop a deposit belongs to is settled below by the card the message
    // names. For a phone carrying one shop this is exactly what it was before.
    const merchantIds = await this.repo.findDeviceMerchantIds(
      credit.tx,
      credit.deviceId,
      credit.merchantId,
    );
    await this.repo.lockDepositKeys(credit.tx, merchantIds, amountRial);
    const cards = await this.repo.findCardsOfMerchants(credit.tx, merchantIds);
    const receiving = resolveReceivingCards(cards, credit, credit.parsed);
    credit = { ...credit, carriedMerchantIds: merchantIds };
    const deposits = await this.findDepositsOnSameCard(credit, amountRial, receiving);
    const report = { source: credit.source, body: credit.body, reference: credit.parsed.reference };
    const original = deposits.find((deposit) => isSameDeposit(report, deposit));
    if (original) {
      const repeat = {
        matchStatus: 'ignored' as const,
        failureReason: 'DUPLICATE_NOTIFICATION' as const,
        orderId: original.orderId,
        candidatesCount: 0,
      };
      return this.closeWithoutOrder(credit, receiving, repeat, original.merchantId);
    }

    const unmatched = { matchStatus: 'unmatched' as const, orderId: null };
    const rejection = this.rejectBeforeMatching(credit, receiving);
    if (rejection) {
      return this.closeWithoutOrder(credit, receiving, {
        ...unmatched,
        failureReason: rejection,
        candidatesCount: 0,
      });
    }

    // The card decides, not the shop: every shop that shares it waits for money on the same account.
    const lockedOrders = await this.repo.lockCandidateOrders(credit.tx, {
      cardIds: receiving.cardIds,
      totalAmountRial: amountRial,
      paymentTimeIso: credit.paymentTime.toISOString(),
      graceMinutes: this.config.env.MATCH_WINDOW_GRACE_MINUTES,
    });
    // After an earlier deposit of this amount, only an order still waiting may take another one.
    const candidates = selectCandidates(lockedOrders, credit.paymentTime, deposits.length === 0);
    const order = candidates.length === 1 ? candidates[0] : undefined;
    if (order) return this.settleOrder(credit, order);

    if (candidates.length > 1) {
      return this.closeWithoutOrder(credit, receiving, {
        ...unmatched,
        failureReason: 'MULTIPLE_MATCHING_ORDERS',
        candidatesCount: candidates.length,
      });
    }
    return this.closeWithoutOrder(credit, receiving, {
      ...unmatched,
      failureReason:
        deposits.length > 0
          ? 'POSSIBLE_DOUBLE_PAYMENT'
          : await this.explainNoCandidate(credit, amountRial, receiving.cardIds),
      candidatesCount: 0,
    });
  }

  private async settleOrder(
    credit: CreditToMatch,
    order: Awaited<ReturnType<IngestRepository['lockCandidateOrders']>>[number],
  ): Promise<MatchOutcome> {
    const effects = await this.recordMatchedOrderInTx({
      tx: credit.tx,
      inboundId: credit.inboundId,
      merchantId: order.merchantId,
      inboundSource: credit.source,
      parsed: credit.parsed,
      order,
    });
    return {
      matched: true,
      matchStatus: 'matched',
      failureReason: null,
      orderId: order.id,
      ...effects,
    };
  }

  private async handleDedupeConflict(tx: DbTx, dedupeHash: string): Promise<IngestTxResult> {
    const existing = await this.repo.findByDedupeHash(tx, dedupeHash);
    if (!existing) {
      throw new Error('Dedupe conflict occurred but existing record missing');
    }
    return {
      response: {
        accepted: true,
        dedupe: true,
        match: existing.matchStatus === 'matched',
        inbound_id: existing.id,
        match_status: existing.matchStatus,
        order_id: existing.matchedOrderId,
        failure_reason: existing.failureReason ?? null,
        transaction_kind: existing.parsed?.transactionKind ?? null,
      },
      deliveryIdToEnqueue: null,
      outboxDeliveryIds: [],
      paidPaymentLinkPublicId: null,
      unmatchedNotification: null,
    };
  }

  private async recordUnmatchedOutboxIfRealTx(params: {
    tx: DbTx;
    merchantId: string;
    inboundId: string;
    amountRial: number;
    source: 'sms' | 'notification';
  }): Promise<string[]> {
    const dbTx = params.tx as unknown as { insert?: typeof params.tx.insert };
    if (typeof dbTx.insert !== 'function') {
      return [];
    }
    const outbox = await recordOutboxEventInTx(params.tx, {
      merchantId: params.merchantId,
      paymentLinkId: null,
      orderId: null,
      event: 'payment_link.unmatched',
      data: {
        payment_link_id: null,
        order_ref: null,
        total_rial: params.amountRial,
        status: 'unmatched',
        inbound_source: params.source,
        inbound_id: params.inboundId,
      },
      allowLegacyFallback: false,
    });
    return outbox.deliveryIds;
  }

  private async markInvalidInboundInTx(
    tx: DbTx,
    inboundId: string,
    reason: string,
  ): Promise<IngestTxResult> {
    await this.repo.updateInboundStatus(tx, {
      inboundId,
      matchStatus: 'invalid',
      parsed: null,
      matchedOrderId: null,
      failureReason: reason,
    });
    return {
      response: {
        accepted: true,
        dedupe: false,
        match: false,
        inbound_id: inboundId,
        match_status: 'invalid',
        order_id: null,
        failure_reason: reason,
        transaction_kind: null,
      },
      deliveryIdToEnqueue: null,
      outboxDeliveryIds: [],
      paidPaymentLinkPublicId: null,
      unmatchedNotification: null,
    };
  }

  private async parseAndResolveNewInbound(
    tx: DbTx,
    inboundId: string,
    device: DeviceAuthContext,
    input: IngestMessageInput,
    paymentTime: Date,
  ): Promise<IngestTxResult> {
    const parseResult = await this.bankPatterns.parseInbound({
      body: input.body,
      sender: input.sender,
      packageName: input.package_name,
      preferredBankCode: device.cardBankCode,
    });
    if (!parseResult.ok) {
      // A reversal/failed-deposit SMS is not a new credit — try to link it back to an already-paid
      // order and claw it back, instead of silently discarding it.
      if (parseResult.reason === 'REVERSAL_OR_FAILED_MESSAGE') {
        return this.handleReversalInTx(tx, inboundId, device, input);
      }
      return this.markInvalidInboundInTx(tx, inboundId, parseResult.reason);
    }

    const parsed = parseResult.parsed;
    const matchOutcome = await this.applyCandidatesInTx({
      tx,
      inboundId,
      merchantId: device.merchantId,
      deviceId: device.deviceId,
      cardId: device.cardId,
      source: input.source,
      sender: input.sender,
      body: input.body,
      paymentTime,
      parsed,
    });
    return this.buildCreditTxResult({
      tx,
      merchantId: (!matchOutcome.matched && matchOutcome.merchantId) || device.merchantId,
      inboundId,
      source: input.source,
      parsed,
      outcome: matchOutcome,
    });
  }

  private async buildCreditTxResult(params: {
    tx: DbTx;
    merchantId: string;
    inboundId: string;
    source: 'sms' | 'notification';
    parsed: ParsedInboundData;
    outcome: MatchOutcome;
  }): Promise<IngestTxResult> {
    const { outcome, parsed } = params;
    const response: IngestResponseDto = {
      accepted: true,
      dedupe: false,
      match: outcome.matched,
      inbound_id: params.inboundId,
      match_status: outcome.matchStatus,
      order_id: outcome.orderId,
      failure_reason: outcome.failureReason,
      transaction_kind: parsed.transactionKind ?? null,
    };
    const silent = {
      response,
      deliveryIdToEnqueue: null,
      outboxDeliveryIds: [],
      paidPaymentLinkPublicId: null,
      unmatchedNotification: null,
    };
    if (outcome.matched) {
      return {
        ...silent,
        deliveryIdToEnqueue: outcome.deliveryIdToEnqueue,
        outboxDeliveryIds: outcome.outboxDeliveryIds,
        paidPaymentLinkPublicId: outcome.paidPaymentLinkPublicId,
        paidLinkStatus: outcome.targetStatus,
      };
    }
    // A repeat of an already credited deposit needs nobody's attention.
    if (outcome.matchStatus === 'ignored') return silent;
    return this.buildUnmatchedTxResult({
      tx: params.tx,
      response,
      merchantId: params.merchantId,
      amountRial: parsed.amountRial,
      source: params.source,
      candidatesCount: outcome.candidatesCount,
    });
  }

  private async maybeCreateReversedWebhookInTx(params: {
    tx: DbTx;
    inboundId: string;
    merchantId: string;
    now: Date;
    order: Awaited<ReturnType<IngestRepository['lockReversiblePaidOrder']>> & object;
  }): Promise<string | null> {
    const webhookUrl = await this.repo.findMerchantWebhookUrl(params.tx, params.merchantId);
    if (!webhookUrl) return null;
    const delivery = await this.repo.createWebhookDelivery(params.tx, {
      merchantId: params.merchantId,
      orderId: params.order.id,
      event: 'order.reversed',
      payload: {
        event: 'order.reversed',
        order_id: params.order.id,
        merchant_order_ref: params.order.merchantOrderRef,
        total_amount_rial: bigIntRialToSafeNumber(params.order.totalAmountRial),
        reversed_at: params.now.toISOString(),
        reversal_inbound_id: params.inboundId,
      },
    });
    return delivery?.id ?? null;
  }

  private buildReversalResponse(
    inboundId: string,
    matchStatus: 'reversed' | 'invalid',
    orderId: string | null,
    failureReason: FailureReason | null,
  ): IngestResponseDto {
    const transactionKind: TransactionKind = 'reversal';
    return {
      accepted: true,
      dedupe: false,
      match: false,
      inbound_id: inboundId,
      match_status: matchStatus,
      order_id: orderId,
      failure_reason: failureReason,
      transaction_kind: transactionKind,
    };
  }

  /** A spoofed "reversal" must not claw back a paid order. */
  private async refuseUntrustedReversal(
    tx: DbTx,
    inboundId: string,
    merchantId: string,
  ): Promise<IngestTxResult> {
    const result = await this.markInvalidInboundInTx(tx, inboundId, 'UNTRUSTED_SENDER');
    return {
      ...result,
      unmatchedNotification: {
        merchantId,
        entityId: inboundId,
        summary: 'Reversal message from a personal mobile number was not applied',
      },
    };
  }

  private async handleReversalInTx(
    tx: DbTx,
    inboundId: string,
    device: DeviceAuthContext,
    input: IngestMessageInput,
  ): Promise<IngestTxResult> {
    if (isUntrustedSender(input, (sender) => this.bankPatterns.isRegisteredSender(sender))) {
      return this.refuseUntrustedReversal(tx, inboundId, device.merchantId);
    }
    const reversal = await this.bankPatterns.parseReversal({
      body: input.body,
      sender: input.sender,
      packageName: input.package_name,
      preferredBankCode: device.cardBankCode,
    });
    if (!reversal.ok) {
      return this.markInvalidInboundInTx(tx, inboundId, 'REVERSAL_OR_FAILED_MESSAGE');
    }

    const totalAmountRial: Rial = toRial(reversal.amountRial);
    const merchantIds = await this.repo.findDeviceMerchantIds(tx, device.deviceId, device.merchantId);
    const cards = await this.repo.findCardsOfMerchants(tx, merchantIds);
    const cardId = onlyCard(resolveReceivingCards(cards, device, reversal));
    if (!cardId) return this.recordOrphanReversal(tx, inboundId, device.merchantId, totalAmountRial);
    const windowStart = new Date(Date.now() - this.config.env.REVERSAL_WINDOW_HOURS * 3_600_000);
    const paidOrder = await this.repo.lockReversiblePaidOrder(tx, {
      cardId,
      totalAmountRial,
      windowStart,
    });

    if (!paidOrder) {
      return this.recordOrphanReversal(tx, inboundId, device.merchantId, totalAmountRial);
    }
    return this.reversePaidOrder(tx, inboundId, input.source, paidOrder);
  }

  private async recordOrphanReversal(
    tx: DbTx,
    inboundId: string,
    merchantId: string,
    totalAmountRial: Rial,
  ): Promise<IngestTxResult> {
    await this.repo.updateInboundStatus(tx, {
      inboundId,
      matchStatus: 'invalid',
      parsed: null,
      matchedOrderId: null,
      failureReason: 'REVERSAL_NO_MATCHING_PAID_ORDER',
    });
    await this.repo.insertReversalAlertInTx(tx, {
      merchantId,
      orderId: null,
      orderRef: null,
      totalAmountRial,
      dedupeSuffix: inboundId,
    });
    return {
      response: this.buildReversalResponse(
        inboundId,
        'invalid',
        null,
        'REVERSAL_NO_MATCHING_PAID_ORDER',
      ),
      deliveryIdToEnqueue: null,
      outboxDeliveryIds: [],
      paidPaymentLinkPublicId: null,
      unmatchedNotification: {
        merchantId,
        entityId: inboundId,
        summary: `Reversal with no matching paid order (${totalAmountRial} Rial)`,
      },
    };
  }

  private async reversePaidOrder(
    tx: DbTx,
    inboundId: string,
    source: 'sms' | 'notification',
    paidOrder: NonNullable<Awaited<ReturnType<IngestRepository['lockReversiblePaidOrder']>>>,
  ): Promise<IngestTxResult> {
    const { merchantId } = paidOrder;
    const now = new Date();
    const reversed = await this.repo.markOrderReversed(tx, {
      orderId: paidOrder.id,
      merchantId,
      now,
    });
    if (!reversed) {
      await this.repo.updateInboundStatus(tx, {
        inboundId,
        matchStatus: 'invalid',
        parsed: null,
        matchedOrderId: paidOrder.id,
        failureReason: 'REVERSAL_ORDER_NOT_REVERSIBLE',
      });
      return {
        response: this.buildReversalResponse(
          inboundId,
          'invalid',
          paidOrder.id,
          'REVERSAL_ORDER_NOT_REVERSIBLE',
        ),
        deliveryIdToEnqueue: null,
        outboxDeliveryIds: [],
        paidPaymentLinkPublicId: null,
        unmatchedNotification: null,
      };
    }

    patchRequestContext({ orderId: paidOrder.id });
    await this.repo.updateInboundStatus(tx, {
      inboundId,
      matchStatus: 'reversed',
      parsed: null,
      matchedOrderId: paidOrder.id,
      merchantId,
      failureReason: null,
    });
    await this.repo.insertReversalAlertInTx(tx, {
      merchantId,
      orderId: paidOrder.id,
      orderRef: paidOrder.merchantOrderRef,
      totalAmountRial: paidOrder.totalAmountRial,
      dedupeSuffix: paidOrder.id,
    });

    return {
      response: this.buildReversalResponse(inboundId, 'reversed', paidOrder.id, null),
      ...(await this.emitReversalEffectsInTx({ tx, inboundId, merchantId, source, paidOrder, now })),
      unmatchedNotification: null,
    };
  }

  private async emitReversalEffectsInTx(params: {
    tx: DbTx;
    inboundId: string;
    merchantId: string;
    source: 'sms' | 'notification';
    paidOrder: NonNullable<Awaited<ReturnType<IngestRepository['lockReversiblePaidOrder']>>>;
    now: Date;
  }) {
    const { tx, inboundId, merchantId, source, paidOrder, now } = params;
    const link = await this.repo.reverseLinkedPaymentLinkInTx(tx, { orderId: paidOrder.id, now });
    let outboxDeliveryIds: string[] = [];
    if (link) {
      const outbox = await recordOutboxEventInTx(tx, {
        merchantId,
        paymentLinkId: link.publicId,
        orderId: paidOrder.id,
        event: 'payment_link.reversed',
        createdAt: now,
        data: {
          payment_link_id: link.publicId,
          order_ref: link.orderRef,
          total_rial: bigIntRialToSafeNumber(paidOrder.totalAmountRial),
          status: 'reversed',
          inbound_source: source,
        },
      });
      outboxDeliveryIds = outbox.deliveryIds;
    }

    const legacyDeliveryId = await this.maybeCreateReversedWebhookInTx({
      tx,
      inboundId,
      merchantId,
      now,
      order: paidOrder,
    });

    return {
      deliveryIdToEnqueue: legacyDeliveryId,
      outboxDeliveryIds,
      paidPaymentLinkPublicId: link?.publicId ?? null,
      paidLinkStatus: 'reversed' as const,
    };
  }

  private async buildUnmatchedTxResult(params: {
    tx: DbTx;
    response: IngestResponseDto;
    merchantId: string;
    amountRial: number;
    source: 'sms' | 'notification';
    candidatesCount: number;
  }): Promise<IngestTxResult> {
    const inboundId = params.response.inbound_id;
    const outboxIds = await this.recordUnmatchedOutboxIfRealTx({ ...params, inboundId });
    return {
      response: params.response,
      deliveryIdToEnqueue: null,
      outboxDeliveryIds: outboxIds,
      paidPaymentLinkPublicId: null,
      unmatchedNotification: {
        merchantId: params.merchantId,
        entityId: inboundId,
        summary: `Unmatched credit ${params.amountRial} Rial (candidates=${params.candidatesCount})`,
      },
    };
  }

  private async executeIngestTx(
    tx: DbTx,
    device: DeviceAuthContext,
    input: IngestMessageInput,
    dedupeHash: string,
    bankTsDate: Date,
  ): Promise<IngestTxResult> {
    const receivedAt = new Date();
    const inserted = await this.repo.tryInsertNewInbound(tx, {
      merchantId: device.merchantId,
      deviceId: device.deviceId,
      cardId: device.cardId,
      source: input.source,
      dedupeHash,
      sender: input.sender,
      packageName: input.package_name ?? null,
      body: input.body,
      bankTs: bankTsDate,
      receivedAt,
    });
    if (!inserted) return this.handleDedupeConflict(tx, dedupeHash);
    const paymentTime = effectiveBankTime(bankTsDate, receivedAt);
    return this.parseAndResolveNewInbound(tx, inserted.id, device, input, paymentTime);
  }

  async ingestMessage(device: DeviceAuthContext, input: IngestMessageInput): Promise<IngestResponseDto> {
    const startedAtNs = process.hrtime.bigint();
    const bankTsDate = new Date(input.bank_ts);
    const dedupeHash = computeInboundDedupeHash({
      deviceUuid: device.deviceUuid,
      sender: input.sender,
      bankTsIso: bankTsDate.toISOString(),
      body: input.body,
    });

    const txResult = await this.repo.runInTransaction((tx) =>
      this.executeIngestTx(tx, device, input, dedupeHash, bankTsDate),
    );

    const elapsedSec = Number(process.hrtime.bigint() - startedAtNs) / 1_000_000_000;
    this.effects.recordIngestOutcome({
      source: input.source,
      elapsedSec,
      matchStatus: txResult.response.match_status,
      dedupe: txResult.response.dedupe,
      merchantId: device.merchantId,
    });
    await this.effects.enqueueWebhookDelivery(txResult.deliveryIdToEnqueue);
    await this.effects.enqueueWebhookDeliveries(txResult.outboxDeliveryIds, true);
    await this.effects.publishPaymentLinkStatus(
      txResult.paidPaymentLinkPublicId,
      txResult.paidLinkStatus ?? 'paid',
    );
    // Said once more on a channel of its own, for listeners that watch every payment rather than
    // one: the Telegram bot owes an answer to a chat it alone knows about.
    if (txResult.paidPaymentLinkPublicId && (txResult.paidLinkStatus ?? 'paid') === 'paid') {
      await this.effects.announcePaidPaymentLink(txResult.paidPaymentLinkPublicId);
    }
    if (txResult.unmatchedNotification) {
      await this.effects.notifyUnmatchedInbound(txResult.unmatchedNotification);
    }
    return txResult.response;
  }

  async listAdminInbound(admin: AdminAuthContext, query: InboundQueryInput) {
    const allowedMerchantIds = admin.memberships.map((m) => m.merchantId);
    const scopedMerchantId = await this.tenancy.resolveMerchantScope(
      query.merchant_id,
      allowedMerchantIds,
    );

    const result = await this.repo.findPaginated({
      allowedMerchantIds,
      merchantId: scopedMerchantId,
      matchStatus: query.match_status,
      source: query.source,
      search: query.search,
      from: query.from ? new Date(query.from) : undefined,
      to: query.to ? new Date(query.to) : undefined,
      page: query.page,
      limit: query.limit,
      exportAll: query.export === 'csv',
    });

    return {
      items: result.items.map((m) => ({
        id: m.id,
        merchant_id: m.merchantId,
        device_id: m.deviceId,
        card_id: m.cardId,
        source: m.source,
        dedupe_hash: m.dedupeHash,
        sender: m.sender,
        package_name: m.packageName,
        body: m.body,
        bank_ts: m.bankTs.toISOString(),
        received_at: m.receivedAt.toISOString(),
        parsed: m.parsed,
        match_status: m.matchStatus,
        matched_order_id: m.matchedOrderId,
        failure_reason: m.failureReason,
      })),
      total: result.total,
      page: query.page,
      limit: query.limit,
    };
  }

  async getRawInbound(admin: AdminAuthContext, inboundId: string, ip: string) {
    const row = await this.repo.findById(inboundId);
    if (!row) {
      throw new AppProblemException({
        status: HttpStatus.NOT_FOUND,
        code: ERROR_CODES.NOT_FOUND,
        title: 'Inbound Message Not Found',
        detail: 'Inbound record does not exist',
      });
    }

    await this.tenancy.resolveMerchantScope(
      row.merchantId,
      admin.memberships.map((m) => m.merchantId),
    );

    await this.audit.log({
      actorUserId: admin.userId,
      merchantId: row.merchantId,
      action: 'inbound.raw_export',
      entity: 'inbound_message',
      entityId: row.id,
      before: null,
      after: { match_status: row.matchStatus, sender: row.sender },
      ip,
    });

    return {
      id: row.id,
      merchant_id: row.merchantId,
      device_id: row.deviceId,
      card_id: row.cardId,
      source: row.source,
      dedupe_hash: row.dedupeHash,
      sender: row.sender,
      package_name: row.packageName,
      body: row.body,
      bank_ts: row.bankTs.toISOString(),
      received_at: row.receivedAt.toISOString(),
      parsed: row.parsed,
      match_status: row.matchStatus,
      matched_order_id: row.matchedOrderId,
      failure_reason: row.failureReason,
    };
  }

  async getFixContext(admin: AdminAuthContext, inboundId: string) {
    const row = await this.repo.findById(inboundId);
    if (!row) {
      throw new AppProblemException({
        status: HttpStatus.NOT_FOUND,
        code: ERROR_CODES.NOT_FOUND,
        title: 'Inbound Message Not Found',
        detail: 'Inbound record does not exist',
      });
    }

    const allowedMerchantIds = admin.memberships.map((m) => m.merchantId);
    await this.tenancy.resolveMerchantScope(row.merchantId, allowedMerchantIds);

    const detectedBank = this.bankPatterns.detectBankHintFromBody(row.body);
    const [candidatePatterns, pendingOrders] = await Promise.all([
      this.bankPatterns.findPatternsForBank(detectedBank?.bank_code),
      this.repo.findPendingOrdersOnCardsOf(row.merchantId, allowedMerchantIds, 15),
    ]);
    const parsedAmountRial = row.parsed?.amountRial ?? null;

    return {
      inbound_id: row.id,
      source: row.source,
      sender: row.sender,
      package_name: row.packageName,
      body: row.body,
      match_status: row.matchStatus,
      failure_reason: row.failureReason,
      parsed: row.parsed,
      detected_bank: detectedBank,
      bank_catalog: this.bankPatterns.getBankCatalogSummary(),
      candidate_patterns: candidatePatterns,
      pending_orders: pendingOrders.map((o) => {
        const totalRial = bigIntRialToSafeNumber(o.order.totalAmountRial);
        return {
          id: o.order.id,
          merchant_order_ref: o.order.merchantOrderRef,
          total_amount_rial: totalRial,
          base_amount_rial: bigIntRialToSafeNumber(o.order.baseAmountRial),
          code: o.order.code,
          card_masked: o.cardMasked,
          bank_code: o.bankCode,
          reserved_at: o.order.reservedAt.toISOString(),
          expires_at: o.order.expiresAt.toISOString(),
          amount_diff_rial: parsedAmountRial !== null ? parsedAmountRial - totalRial : null,
        };
      }),
    };
  }

  private async commitInvalidReplayOutcome(
    tx: DbTx,
    inboundId: string,
    merchantId: string,
    reason: string,
    auditBefore: Record<string, unknown>,
  ) {
    await this.repo.updateInboundStatus(tx, {
      inboundId,
      matchStatus: 'invalid',
      parsed: null,
      matchedOrderId: null,
      failureReason: reason,
    });
    return {
      payload: {
        replayed: true,
        already_matched: false,
        match: false,
        inbound_id: inboundId,
        match_status: 'invalid' as const,
        order_id: null,
        parsed: null,
        failure_reason: reason,
      },
      merchantId,
      deliveryIdToEnqueue: null as string | null,
      outboxDeliveryIds: [] as string[],
      paidPaymentLinkPublicId: null as string | null,
      paidLinkStatus: 'paid' as 'paid' | 'paid_review',
      auditBefore,
      auditAfter: { match_status: 'invalid', matched_order_id: null, failure_reason: reason },
    };
  }

  private async runReplayMatch(
    tx: DbTx,
    existing: NonNullable<Awaited<ReturnType<IngestRepository['lockInboundById']>>>,
    auditBefore: Record<string, unknown>,
  ) {
    const preferredBankCode = await this.repo.findCardBankCode(existing.cardId);
    const parseResult = await this.bankPatterns.parseInbound({
      body: existing.body,
      sender: existing.sender,
      packageName: existing.packageName,
      ...(preferredBankCode ? { preferredBankCode } : {}),
      forceReload: true,
    });
    if (!parseResult.ok) {
      return this.commitInvalidReplayOutcome(
        tx,
        existing.id,
        existing.merchantId,
        parseResult.reason,
        auditBefore,
      );
    }

    const phoneMerchantId = await this.repo.findDeviceMerchantId(tx, existing.deviceId);
    const matchOutcome = await this.applyCandidatesInTx({
      tx,
      inboundId: existing.id,
      merchantId: phoneMerchantId ?? existing.merchantId,
      deviceId: existing.deviceId,
      cardId: existing.cardId,
      source: existing.source,
      sender: existing.sender,
      body: existing.body,
      paymentTime: effectiveBankTime(existing.bankTs, existing.receivedAt),
      parsed: parseResult.parsed,
    });
    const { matchStatus, orderId, failureReason } = matchOutcome;

    return {
      payload: {
        replayed: true,
        already_matched: false,
        match: matchOutcome.matched,
        inbound_id: existing.id,
        match_status: matchStatus,
        order_id: orderId,
        parsed: parseResult.parsed,
        failure_reason: failureReason,
      },
      merchantId: existing.merchantId,
      deliveryIdToEnqueue: matchOutcome.matched ? matchOutcome.deliveryIdToEnqueue : null,
      outboxDeliveryIds: matchOutcome.matched ? matchOutcome.outboxDeliveryIds : [],
      paidPaymentLinkPublicId: matchOutcome.matched ? matchOutcome.paidPaymentLinkPublicId : null,
      paidLinkStatus: matchOutcome.matched
        ? matchOutcome.targetStatus
        : ('paid' as 'paid' | 'paid_review'),
      auditBefore,
      auditAfter: { match_status: matchStatus, matched_order_id: orderId, failure_reason: failureReason },
    };
  }

  private async executeReplayTx(tx: DbTx, allowedMerchantIds: string[], inboundId: string) {
    const existing = await this.repo.lockInboundById(tx, inboundId);
    if (!existing) {
      throw new AppProblemException({
        status: HttpStatus.NOT_FOUND,
        code: ERROR_CODES.NOT_FOUND,
        title: 'Inbound Message Not Found',
        detail: 'Inbound record does not exist',
      });
    }
    await this.tenancy.resolveMerchantScope(existing.merchantId, allowedMerchantIds);

    const settledStatus =
      existing.matchStatus === 'reversed' ||
      (existing.matchStatus === 'matched' && existing.matchedOrderId)
        ? existing.matchStatus
        : null;
    if (settledStatus) {
      return {
        payload: {
          replayed: false,
          already_matched: true,
          match: settledStatus === 'matched',
          inbound_id: existing.id,
          match_status: settledStatus,
          order_id: existing.matchedOrderId,
          parsed: existing.parsed,
          failure_reason: null as string | null,
        },
        merchantId: existing.merchantId,
        deliveryIdToEnqueue: null as string | null,
        outboxDeliveryIds: [] as string[],
        paidPaymentLinkPublicId: null as string | null,
        paidLinkStatus: 'paid' as 'paid' | 'paid_review',
        auditBefore: null as Record<string, unknown> | null,
        auditAfter: null as Record<string, unknown> | null,
      };
    }

    return this.runReplayMatch(tx, existing, {
      match_status: existing.matchStatus,
      matched_order_id: existing.matchedOrderId,
      failure_reason: existing.failureReason,
    });
  }

  async replayInbound(admin: AdminAuthContext, inboundId: string, ip: string) {
    const allowedMerchantIds = admin.memberships.map((m) => m.merchantId);
    const txResult = await this.repo.runInTransaction((tx) =>
      this.executeReplayTx(tx, allowedMerchantIds, inboundId),
    );

    if (txResult.auditAfter) {
      await this.audit.log({
        actorUserId: admin.userId,
        merchantId: txResult.merchantId,
        action: 'inbound.replay',
        entity: 'inbound_message',
        entityId: inboundId,
        before: txResult.auditBefore,
        after: txResult.auditAfter,
        ip,
      });
    }
    if (txResult.payload.match && txResult.payload.replayed) {
      this.effects.recordOrderPaid(txResult.merchantId);
    }
    await this.effects.enqueueWebhookDelivery(txResult.deliveryIdToEnqueue);
    await this.effects.enqueueWebhookDeliveries(txResult.outboxDeliveryIds, true);
    await this.effects.publishPaymentLinkStatus(
      txResult.paidPaymentLinkPublicId,
      txResult.paidLinkStatus,
    );
    return txResult.payload;
  }
}
