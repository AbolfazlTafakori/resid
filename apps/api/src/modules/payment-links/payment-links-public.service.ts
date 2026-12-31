import { HttpStatus, Injectable } from '@nestjs/common';
import {
  bigIntRialToSafeNumber,
  ERROR_CODES,
  findBankEntry,
  PUBLIC_LINK_POLL_MAX_WAIT_MS,
  type PublicBrand,
  type PublicPaymentLink,
} from '@resid/shared';
import { buildSignedReturnUrl, openSecret } from '@resid/shared/server';
import type { Response } from 'express';
import { AppConfigService } from '../../common/config/app-config.service';
import { AppProblemException } from '../../common/errors/problem.exception';
import { recordOutboxEventInTx } from '../../common/events/outbox-event.util';
import { RedisService } from '../../common/redis/redis.service';
import { OrderEffectsService } from '../../worker/order-effects.service';
import { PaymentLinksRepository } from './payment-links.repository';

type JoinedPublicRow = NonNullable<
  Awaited<ReturnType<PaymentLinksRepository['findPublicJoinByPublicId']>>
>;

/** Anything else cannot be a link, and characters such as NUL would make the query itself fail. */
export const PUBLIC_ID = /^[\w-]{1,64}$/;

function parseAfterTimestamp(raw: string | undefined): number {
  if (!raw) return 0;
  if (/^\d+$/.test(raw)) {
    const num = Number(raw);
    return Number.isFinite(num) ? (num < 10_000_000_000 ? num * 1000 : num) : 0;
  }
  const ms = Date.parse(raw);
  return Number.isFinite(ms) ? ms : 0;
}

@Injectable()
export class PaymentLinksPublicService {
  constructor(
    private readonly repo: PaymentLinksRepository,
    private readonly config: AppConfigService,
    private readonly redis: RedisService,
    private readonly effects: OrderEffectsService,
  ) {}

  async enforcePublicRateLimit(
    res: Response,
    bucketKey: string,
    limitPerMin: number,
  ): Promise<void> {
    const rl = await this.redis.consumeTokenBucket(bucketKey, limitPerMin);
    res.setHeader('X-RateLimit-Limit', String(limitPerMin));
    res.setHeader('X-RateLimit-Remaining', String(rl.remaining));
    res.setHeader('Cache-Control', 'private, no-store');
    if (!rl.allowed) {
      res.setHeader('Retry-After', String(rl.retryAfterSeconds));
      throw new AppProblemException({
        status: HttpStatus.TOO_MANY_REQUESTS,
        code: ERROR_CODES.RATE_LIMITED,
        title: 'Rate Limit Exceeded',
        detail: 'Too many requests to public payment link endpoint',
      });
    }
  }

  private resolvePublicCardFields(joined: JoinedPublicRow) {
    const settings = joined.merchantSettings;
    let cardNumber = joined.cardMasked;
    let isMasked = true;
    // Nobody should pay a closed link, so its page no longer gives out the full card number.
    const isPayable = joined.link.status === 'pending';
    if (isPayable && settings.exposeCardNumber !== false && joined.cardEncrypted) {
      try {
        cardNumber = openSecret(
          joined.cardEncrypted,
          this.config.env.APP_ENCRYPTION_KEY,
          this.config.previousEncryptionKeys,
        );
        isMasked = false;
      } catch {
        cardNumber = joined.cardMasked;
        isMasked = true;
      }
    }
    return {
      cardNumber,
      isMasked,
      // Bank apps show the holder before a transfer, so payers need the name to compare with.
      cardHolderName: isPayable && settings.exposeCardHolder !== false ? joined.ownerName : null,
    };
  }

  private async recordFirstViewIfNeeded(joined: JoinedPublicRow): Promise<Date | null> {
    if (joined.link.viewedAt) return joined.link.viewedAt;
    const now = new Date();
    const viewTx = await this.repo.runInTransaction(async (tx) => {
      const row = await this.repo.markViewedOnceInTx(tx, joined.link.publicId, now);
      if (!row) return { deliveryIds: [] as string[], viewedAt: null as Date | null };
      const outbox = await recordOutboxEventInTx(tx, {
        merchantId: joined.link.merchantId,
        paymentLinkId: joined.link.publicId,
        orderId: joined.link.orderId,
        event: 'payment_link.viewed',
        createdAt: now,
        data: {
          payment_link_id: joined.link.publicId,
          order_ref: joined.link.orderRef,
          total_rial: bigIntRialToSafeNumber(joined.link.totalAmountRial),
          status: row.status,
        },
      });
      return { deliveryIds: outbox.deliveryIds, viewedAt: row.viewedAt };
    });
    await this.effects.enqueueWebhookDeliveries(viewTx.deliveryIds, true);
    return viewTx.viewedAt;
  }

  private buildPublicBrand(joined: JoinedPublicRow): PublicBrand {
    const settings = joined.merchantSettings;
    const hideBySetting = Boolean(settings.hidePoweredBy);
    const b = joined.brand;
    if (!b) {
      return {
        accent: '#0055FF',
        bg: null,
        radius: 'lg',
        font_scale: 1,
        logo_url: null,
        logo_position: 'top',
        instructions_text: null,
        success_text: settings.successText ?? null,
        show_powered_by: !hideBySetting,
        support_url: settings.supportUrl ?? null,
      };
    }
    return {
      accent: b.accentColor,
      bg: b.bgColor,
      radius: b.radius,
      font_scale: Number(b.fontScale),
      logo_url: b.logoUrl,
      logo_position: b.logoPosition,
      instructions_text: b.instructionsText,
      success_text: b.successText ?? settings.successText ?? null,
      show_powered_by: b.showPoweredBy && !hideBySetting,
      support_url: settings.supportUrl ?? null,
    };
  }

  private buildSignedCallback(joined: JoinedPublicRow, totalRial: number): string | null {
    if (joined.link.status !== 'paid') return null;
    const targetUrl = joined.link.callbackUrl ?? joined.merchantSettings.callbackUrl ?? null;
    if (!targetUrl || !joined.merchantWebhookSecret) return null;
    try {
      const secret = openSecret(
        joined.merchantWebhookSecret,
        this.config.env.APP_ENCRYPTION_KEY,
        this.config.previousEncryptionKeys,
      );
      return buildSignedReturnUrl(
        targetUrl,
        { orderRef: joined.link.orderRef, status: 'paid', totalRial },
        secret,
      );
    } catch {
      return null;
    }
  }

  private resolveSupportAndCallbacks(
    joined: JoinedPublicRow,
    totalRial: number,
    hidePoweredBy: boolean,
  ) {
    const s = joined.merchantSettings;
    return {
      support_telegram: s.supportTelegram ?? null,
      support_phone: s.supportPhone ?? null,
      hide_powered_by: hidePoweredBy,
      callback_url: joined.link.callbackUrl ?? s.callbackUrl ?? null,
      signed_callback_url: this.buildSignedCallback(joined, totalRial),
      callback_button_text: s.callbackButtonText ?? null,
    };
  }

  private serializePublicLinkPayload(
    joined: JoinedPublicRow,
    viewedAt: Date | null,
  ): PublicPaymentLink {
    const cardFields = this.resolvePublicCardFields(joined);
    const totalRial = bigIntRialToSafeNumber(joined.link.totalAmountRial);
    const bank = findBankEntry(joined.bankCode);
    const brand = this.buildPublicBrand(joined);

    return {
      id: joined.link.publicId,
      status: joined.link.status,
      order_ref: joined.link.orderRef,
      base_amount_rial: bigIntRialToSafeNumber(joined.link.baseAmountRial),
      code: joined.link.code,
      total_amount_rial: totalRial,
      total_toman: Math.floor(totalRial / 10),
      card_number: cardFields.cardNumber,
      card_number_masked: joined.cardMasked,
      is_card_masked: cardFields.isMasked,
      card_holder_name: cardFields.cardHolderName,
      bank_code: joined.bankCode,
      bank_name_fa: bank?.nameFa ?? joined.bankCode,
      bank_logo_key: bank?.bankCode ?? 'unknown',
      merchant_name: joined.merchantName,
      ...this.resolveSupportAndCallbacks(joined, totalRial, !brand.show_powered_by),
      brand,
      expires_at: joined.link.expiresAt.toISOString(),
      paid_at: joined.link.paidAt?.toISOString() ?? null,
      updated_at: joined.link.updatedAt.toISOString(),
      viewed_at: viewedAt?.toISOString() ?? null,
    };
  }

  private async findLinkOrThrow(publicId: string): Promise<JoinedPublicRow> {
    const joined = PUBLIC_ID.test(publicId)
      ? await this.repo.findPublicJoinByPublicId(publicId)
      : null;
    if (!joined) {
      throw new AppProblemException({
        status: HttpStatus.NOT_FOUND,
        code: ERROR_CODES.PAYMENT_LINK_NOT_FOUND,
        title: 'Payment Link Not Found',
        detail: 'Payment link does not exist',
      });
    }
    return joined;
  }

  async getPublicLink(publicId: string): Promise<PublicPaymentLink> {
    const joined = await this.findLinkOrThrow(publicId);
    const viewedAt = await this.recordFirstViewIfNeeded(joined);
    return this.serializePublicLinkPayload(joined, viewedAt);
  }

  private buildPollResponse(row: JoinedPublicRow) {
    const totalRial = bigIntRialToSafeNumber(row.link.totalAmountRial);
    return {
      changed: true,
      id: row.link.publicId,
      status: row.link.status,
      paid_at: row.link.paidAt?.toISOString() ?? null,
      expires_at: row.link.expiresAt.toISOString(),
      updated_at: row.link.updatedAt.toISOString(),
      total_rial: totalRial,
      inbound_source: row.link.inboundSource,
      signed_callback_url: this.buildSignedCallback(row, totalRial),
    };
  }

  private waitForPubSubChange(
    publicId: string,
    maxWait: number,
    abortedSignal: { aborted: boolean; onAbort: (cb: () => void) => void },
  ): Promise<boolean> {
    return new Promise<boolean>((resolve) => {
      let settled = false;
      let unsubscribeFn: (() => Promise<void>) | undefined;

      const timer = setTimeout(() => finish(false), maxWait);

      function finish(didChange: boolean): void {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (unsubscribeFn) void unsubscribeFn();
        resolve(didChange);
      }

      abortedSignal.onAbort(() => finish(false));
      if (abortedSignal.aborted) {
        finish(false);
        return;
      }

      void this.redis
        .subscribePaymentLinkStatus(publicId, () => finish(true))
        .then((unsub) => {
          unsubscribeFn = unsub;
          if (settled) void unsub();
        })
        .catch(() => finish(false));
    });
  }

  async pollPublicLink(params: {
    publicId: string;
    after?: string;
    waitMs?: number;
    abortedSignal: { aborted: boolean; onAbort: (cb: () => void) => void };
  }) {
    const initial = await this.findLinkOrThrow(params.publicId);

    const afterMs = parseAfterTimestamp(params.after);
    if (
      initial.link.status !== 'pending' ||
      (afterMs > 0 && initial.link.updatedAt.getTime() > afterMs)
    ) {
      return this.buildPollResponse(initial);
    }

    const maxWait = Math.min(
      PUBLIC_LINK_POLL_MAX_WAIT_MS,
      Math.max(100, params.waitMs ?? PUBLIC_LINK_POLL_MAX_WAIT_MS),
    );
    const notified = await this.waitForPubSubChange(params.publicId, maxWait, params.abortedSignal);
    const latest = await this.repo.findPublicJoinByPublicId(params.publicId);
    if (notified || (latest && latest.link.status !== 'pending')) {
      return latest ? this.buildPollResponse(latest) : null;
    }
    return null;
  }
}
