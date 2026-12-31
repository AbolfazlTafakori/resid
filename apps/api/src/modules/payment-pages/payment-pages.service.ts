import { z } from 'zod';
import { AppConfigService } from '../../common/config/app-config.service';
import { syncUrlWithProxyPort } from '../../common/config/origin-ports';
import { HttpStatus, Injectable } from '@nestjs/common';
import {
  bigIntRialToSafeNumber,
  CARD_TO_CARD_MAX_RIAL,
  computeOrderFeeRial,
  createPaymentLinkSchema,
  orderAmountSchema,
  grossUpForFeeRial,
  type MerchantSettings,
} from '@resid/shared';
import { generateBase62Token } from '@resid/shared/server';
import { ERROR_CODES, type ErrorCode } from '@resid/shared';
import { AppProblemException } from '../../common/errors/problem.exception';
import type { MerchantAuthContext } from '../../common/types/auth.types';
import { PaymentLinksService } from '../payment-links/payment-links.service';
import { OrdersService } from '../orders/orders.service';
import { PaymentPagesRepository, type PaymentPageRow } from './payment-pages.repository';

const pageSchema = createPaymentLinkSchema
  .pick({ callback_url: true, card_id: true, ttl_seconds: true })
  .extend({
    title: z.string().trim().min(1),
    note: z.string().trim().optional(),
    min_amount_rial: orderAmountSchema.default(10_000),
    max_amount_rial: orderAmountSchema.optional(),
  });

@Injectable()
export class PaymentPagesService {
  constructor(
    private readonly config: AppConfigService,
    private readonly repo: PaymentPagesRepository,
    private readonly links: PaymentLinksService,
    private readonly orders: OrdersService,
  ) {}

  private async validateCreateInput(
    merchantId: string,
    input: {
      title: string;
      note?: string;
      min_amount_rial?: number;
      max_amount_rial?: number;
      card_id?: string;
      ttl_seconds?: number;
      callback_url?: string;
    },
  ) {
    const result = pageSchema.safeParse(input);
    if (!result.success) throw this.bad('Invalid payment page settings');

    const min = BigInt(result.data.min_amount_rial);
    if (min >= CARD_TO_CARD_MAX_RIAL) throw this.bad('Minimum exceeds the transfer limit');
    if (result.data.card_id && !(await this.orders.findActiveCard(merchantId, result.data.card_id))) {
      throw this.bad('Card unavailable for this shop');
    }

    const max = result.data.max_amount_rial === undefined ? null : BigInt(result.data.max_amount_rial);
    if (max !== null && max < min) {
      throw this.bad('The most this page will take cannot be less than the least it will take');
    }
    return { data: result.data, min, max };
  }

  async create(
    merchantId: string,
    input: {
      title: string;
      note?: string;
      min_amount_rial?: number;
      max_amount_rial?: number;
      card_id?: string;
      ttl_seconds?: number;
      callback_url?: string;
    },
  ) {
    const { data, min, max } = await this.validateCreateInput(merchantId, input);
    const row = await this.repo.create({
      publicId: generateBase62Token(16),
      merchantId,
      title: data.title.trim(),
      note: data.note?.trim() || null,
      minAmountRial: min,
      maxAmountRial: max,
      cardId: data.card_id ?? null,
      ttlSeconds: data.ttl_seconds,
      callbackUrl: data.callback_url?.trim() || null,
    });
    return this.toOwnerDto(row);
  }

  async list(merchantId: string) {
    const rows = await this.repo.listForMerchant(merchantId);
    return { items: rows.map((row) => this.toOwnerDto(row)) };
  }

  async setActive(merchantId: string, id: string, active: boolean) {
    const row = await this.repo.findForMerchant(merchantId, id);
    if (!row) throw this.notFound();
    await this.repo.setActive(row.id, active);
    return this.toOwnerDto({ ...row, active });
  }

  /** What the shop itself sees: the address to hand out, and the limits it set. */
  private toOwnerDto(row: PaymentPageRow) {
    const env = this.config.env;
    const base = syncUrlWithProxyPort(
      env.CHECKOUT_BASE_URL,
      env.CADDY_HTTP_PORT,
      env.CADDY_HTTPS_PORT,
    );
    return {
      url: base + '/pay/' + row.publicId,
      id: row.id,
      public_id: row.publicId,
      title: row.title,
      note: row.note,
      min_amount_rial: bigIntRialToSafeNumber(row.minAmountRial),
      max_amount_rial:
        row.maxAmountRial === null ? null : bigIntRialToSafeNumber(row.maxAmountRial),
      card_id: row.cardId,
      ttl_seconds: row.ttlSeconds,
      callback_url: row.callbackUrl,
      active: row.active,
      crypto_enabled: Boolean(row.active && row.cryptoApprovedBy),
      created_at: row.createdAt.toISOString(),
    };
  }

  /**
   * What a payer sees before typing anything: what the page is for, what it will accept, and the
   * fee they will be asked to cover on top. The shop's own figures are never exposed here.
   */
  async publicView(publicId: string) {
    const page = await this.requireOpenPage(publicId);
    const feePercent = await this.feePercentFor(page.merchantId);
    const brand =
      typeof this.repo.findBrand === 'function' ? await this.repo.findBrand(page.merchantId) : null;
    return {
      id: page.publicId,
      title: page.title,
      note: page.note,
      min_amount_rial: bigIntRialToSafeNumber(page.minAmountRial),
      max_amount_rial:
        page.maxAmountRial === null ? null : bigIntRialToSafeNumber(page.maxAmountRial),
      fee_percent: feePercent,
      brand: brand ?? {
        accent: '#0055FF',
        bg: null,
        radius: 'lg' as const,
        font_scale: 1,
        logo_url: null,
        logo_position: 'top' as const,
        instructions_text: null,
        success_text: null,
        show_powered_by: true,
        support_url: null,
      },
    };
  }

  /**
   * Turns the amount a payer typed into a payment of their own. The figure they enter is what the
   * shop is to receive; the fee is added on top, so the shop is left whole and the payer sees the
   * real total before they send anything. From here on it is an ordinary payment link — same unique
   * amount on a card, same matching, same receipt.
   */
  async startPayment(publicId: string, netAmountRial: number, idempotencyKey?: string) {
    if (!orderAmountSchema.safeParse(netAmountRial).success) {
      throw this.bad('Amount must be a positive whole number of Rial');
    }
    const page = await this.requireOpenPage(publicId);
    const net = BigInt(netAmountRial);

    if (net < page.minAmountRial) {
      throw this.bad(
        `This page does not take less than ${page.minAmountRial.toString()} Rial`,
        ERROR_CODES.VALIDATION_ERROR,
      );
    }
    if (page.maxAmountRial !== null && net > page.maxAmountRial) {
      throw this.bad(
        `This page does not take more than ${page.maxAmountRial.toString()} Rial`,
        ERROR_CODES.VALIDATION_ERROR,
      );
    }

    const feePercent = await this.feePercentFor(page.merchantId);
    const { totalRial } = grossUpForFeeRial(net, feePercent);

    // One card-to-card transfer cannot carry more than the bank allows, and the unique code is
    // added on top of this again. Refusing here is kinder than failing after the payer commits.
    if (totalRial >= CARD_TO_CARD_MAX_RIAL) {
      throw this.bad(
        'That amount is larger than a single card-to-card transfer may carry',
        ERROR_CODES.VALIDATION_ERROR,
      );
    }

    const settings = await this.repo.findMerchantSettings(page.merchantId);
    if (settings === null) throw this.notFound();

    const created = await this.links.createLink(
      this.contextFor(page.merchantId, settings),
      {
        base_amount_rial: bigIntRialToSafeNumber(totalRial),
        ttl_seconds: page.ttlSeconds,
        ...(page.cardId ? { card_id: page.cardId } : {}),
        ...(page.callbackUrl ? { callback_url: page.callbackUrl } : {}),
        metadata: {
          payment_page_id: page.id,
          payment_page_public_id: page.publicId,
          requested_rial: bigIntRialToSafeNumber(net),
        },
      },
      idempotencyKey,
    );

    await this.repo.stampPage(created.id, page.id);

    // The reservation adds a unique code on top of what was asked for, so the real total is only
    // known once the payment exists — and the fee is taken from that total, not from the figure fed
    // in. Reporting the earlier guess would understate what the payer sends and what the shop keeps.
    // Working from the created total instead makes every number here the one that will actually
    // happen. The shop is still never short: the code only ever adds, so what it keeps can only rise
    // above what was asked.
    const settled = computeOrderFeeRial(BigInt(created.total_amount_rial), feePercent);

    return {
      id: created.id,
      url: created.url,
      requested_rial: bigIntRialToSafeNumber(net),
      shop_receives_rial: bigIntRialToSafeNumber(settled.netRial),
      fee_rial: bigIntRialToSafeNumber(settled.feeRial),
      total_amount_rial: created.total_amount_rial,
      expires_at: created.expires_at,
    };
  }

  /**
   * A payer has no key of their own: the page says which shop is being paid, and the payment is
   * reserved under that shop exactly as the shop itself would have reserved it.
   */
  private contextFor(merchantId: string, settings: MerchantSettings): MerchantAuthContext {
    return { merchantId, apiKeyId: '', keyId: '', scopes: [], settings };
  }

  private async feePercentFor(merchantId: string): Promise<string> {
    return this.repo.findFeePercent(merchantId);
  }

  private async requireOpenPage(publicId: string): Promise<PaymentPageRow> {
    const page = await this.repo.findByPublicId(publicId);
    if (!page || !page.active) throw this.notFound();
    return page;
  }

  private notFound() {
    return new AppProblemException({
      status: HttpStatus.NOT_FOUND,
      code: ERROR_CODES.NOT_FOUND,
      title: 'Not Found',
      detail: 'No such payment page',
    });
  }

  private bad(detail: string, code: ErrorCode = ERROR_CODES.VALIDATION_ERROR) {
    return new AppProblemException({
      status: HttpStatus.BAD_REQUEST,
      code,
      title: 'Invalid Request',
      detail,
    });
  }
}
