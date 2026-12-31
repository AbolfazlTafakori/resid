import { Injectable } from '@nestjs/common';
import {
  merchantBrands,
  merchants,
  paymentLinks,
  paymentPages,
  plans,
  type ResidDatabase,
} from '@resid/db';
import type { MerchantSettings, PublicBrand } from '@resid/shared';
import { and, desc, eq, isNull } from 'drizzle-orm';
import { DrizzleService } from '../../common/db/drizzle.service';

export interface PaymentPageRow {
  id: string;
  publicId: string;
  merchantId: string;
  title: string;
  note: string | null;
  minAmountRial: bigint;
  maxAmountRial: bigint | null;
  cardId: string | null;
  ttlSeconds: number;
  callbackUrl: string | null;
  active: boolean;
  cryptoApprovedBy: string | null;
  cryptoApprovedAt: Date | null;
  createdAt: Date;
}

@Injectable()
export class PaymentPagesRepository {
  constructor(private readonly drizzle: DrizzleService) {}

  private get db(): ResidDatabase {
    return this.drizzle.db;
  }

  async create(params: {
    publicId: string;
    merchantId: string;
    title: string;
    note?: string | null;
    minAmountRial: bigint;
    maxAmountRial?: bigint | null;
    cardId?: string | null;
    ttlSeconds: number;
    callbackUrl?: string | null;
  }): Promise<PaymentPageRow> {
    const [row] = await this.db
      .insert(paymentPages)
      .values({
        publicId: params.publicId,
        merchantId: params.merchantId,
        title: params.title,
        note: params.note ?? null,
        minAmountRial: params.minAmountRial,
        maxAmountRial: params.maxAmountRial ?? null,
        cardId: params.cardId ?? null,
        ttlSeconds: params.ttlSeconds,
        callbackUrl: params.callbackUrl ?? null,
      })
      .returning();
    return row as PaymentPageRow;
  }

  async findByPublicId(publicId: string): Promise<PaymentPageRow | null> {
    const [row] = await this.db
      .select({ page: paymentPages })
      .from(paymentPages)
      .innerJoin(merchants, eq(merchants.id, paymentPages.merchantId))
      .where(
        and(
          eq(paymentPages.publicId, publicId),
          eq(merchants.status, 'active'),
          isNull(merchants.deletedAt),
        ),
      )
      .limit(1);
    return row?.page ?? null;
  }

  async findForMerchant(merchantId: string, id: string): Promise<PaymentPageRow | null> {
    const [row] = await this.db
      .select()
      .from(paymentPages)
      .where(and(eq(paymentPages.id, id), eq(paymentPages.merchantId, merchantId)))
      .limit(1);
    return (row as PaymentPageRow | undefined) ?? null;
  }

  async listForMerchant(merchantId: string): Promise<PaymentPageRow[]> {
    return await this.db
      .select()
      .from(paymentPages)
      .where(eq(paymentPages.merchantId, merchantId))
      .orderBy(desc(paymentPages.createdAt));
  }

  async setActive(id: string, active: boolean): Promise<void> {
    await this.db
      .update(paymentPages)
      .set({
        active,
        updatedAt: new Date(),
        ...(!active ? { cryptoApprovedBy: null, cryptoApprovedAt: null } : {}),
      })
      .where(eq(paymentPages.id, id));
  }

  /** The settings a payer's payment must be reserved under: the shop's own, not the payer's. */
  async findMerchantSettings(merchantId: string): Promise<MerchantSettings | null> {
    const [row] = await this.db
      .select({ settings: merchants.settings })
      .from(merchants)
      .where(
        and(
          eq(merchants.id, merchantId),
          eq(merchants.status, 'active'),
          isNull(merchants.deletedAt),
        ),
      )
      .limit(1);
    return row?.settings ?? null;
  }

  async findBrand(merchantId: string): Promise<PublicBrand | null> {
    const [row] = await this.db
      .select()
      .from(merchantBrands)
      .where(eq(merchantBrands.merchantId, merchantId))
      .limit(1);
    if (!row) return null;
    return {
      accent: row.accentColor,
      bg: row.bgColor,
      radius: row.radius,
      font_scale: Number(row.fontScale),
      logo_url: row.logoUrl,
      logo_position: row.logoPosition,
      instructions_text: row.instructionsText,
      success_text: row.successText,
      show_powered_by: row.showPoweredBy,
      support_url: null,
    };
  }

  /** The percentage this shop is charged, which the payer is asked to cover on top. */
  async findFeePercent(merchantId: string): Promise<string> {
    const [row] = await this.db
      .select({ feePercent: plans.feePercent, planActive: plans.active })
      .from(merchants)
      .leftJoin(plans, eq(merchants.planId, plans.id))
      .where(and(eq(merchants.id, merchantId), isNull(merchants.deletedAt)))
      .limit(1);
    return row?.planActive ? (row.feePercent ?? '0.00') : '0.00';
  }

  /**
   * Marks which page a payment came from. Kept as a column of its own rather than left in metadata,
   * so a shop can ask what one page has taken without searching through JSON, and so a page that is
   * deleted does not take its payments' history with it.
   */
  async stampPage(linkPublicId: string, pageId: string): Promise<void> {
    await this.db
      .update(paymentLinks)
      .set({ pageId })
      .where(eq(paymentLinks.publicId, linkPublicId));
  }
}
