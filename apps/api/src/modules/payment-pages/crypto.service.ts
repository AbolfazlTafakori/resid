import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { grossUpForFeeRial, orderAmountSchema } from '@resid/shared';
import { z } from 'zod';
import { AppConfigService } from '../../common/config/app-config.service';
import { DrizzleService } from '../../common/db/drizzle.service';
import { PaymentPagesRepository } from './payment-pages.repository';
import { confirmed, type Deposit } from './crypto-chain';
import {
  assets,
  atomicQuote,
  chooseSlot,
  displayAmount,
  depositTerms,
  readWallets,
  sourceSchema,
  symbolSchema,
  routeKey,
  routeInfo,
  type Asset,
} from './crypto-policy';

import { CryptoRates, type Rate } from './crypto-rates';
import { CryptoSettings } from './crypto-settings';
import { OrderEffectsService } from '../../worker/order-effects.service';
import { settleDeposit } from './crypto-settlement';

const quoteSchema = z.object({
  amount_rial: orderAmountSchema,
  asset: symbolSchema,
  network: z.string().min(1).optional(),
  source: sourceSchema,
});
const claimSchema = z.object({
  id: z.uuid(),
  txid: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^(0x)?[0-9a-f]{64}$/)
    .transform((s) => s.replace(/^0x/, '')),
});
const decision = z.object({
  id: z.uuid(),
  status: z.enum(['approved', 'held']),
  note: z.string().trim().min(5).max(500),
});
function selectWallet(
  settings: Awaited<ReturnType<CryptoSettings['settings']>>,
  input: z.infer<typeof quoteSchema>,
) {
  const { asset, source } = input;
  const enabled = settings.routes.filter(
    (r) => r.asset === asset && settings.allowed[source].includes(r.key),
  );
  if (!input.network && enabled.length > 1) throw new BadRequestException('Select a network');
  const network = input.network ?? enabled[0]?.network ?? assets[asset].network;
  const wallet = settings.wallets.find(
    (w) => w.asset === asset && routeInfo(routeKey(w)).network === network,
  );
  if (!wallet) throw new BadRequestException('Unknown asset or network');
  if (!wallet.addresses[source].length || !settings.allowed[source].includes(routeKey(wallet)))
    throw new BadRequestException('Asset unavailable for this source');
  return wallet;
}

const reserveSql = `INSERT INTO crypto_deposits
 (page_id,merchant_id,source,wallet_slot,asset,network,address,amount_atomic,decimals,net_rial,gross_rial,rate_rial,token_master,expires_at,authorized_by)
 SELECT p.id,p.merchant_id,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,now()+interval '15 minutes',p.crypto_approved_by
 FROM payment_pages p JOIN crypto_sources s ON s.merchant_id=p.merchant_id JOIN merchants m ON m.id=p.merchant_id
 WHERE p.id=$1 AND p.merchant_id=$2 AND p.active AND p.crypto_approved_by IS NOT NULL
 AND m.status='active' AND m.deleted_at IS NULL AND s.revision=$15 AND (s.allowed -> $3::text) ? $14::text
 FOR SHARE OF p,s,m
 ON CONFLICT DO NOTHING RETURNING id,expires_at`;

@Injectable()
export class CryptoService extends CryptoSettings {
  private readonly rates: CryptoRates;
  private refreshTimer?: NodeJS.Timeout;
  private readonly keepWarm: boolean;
  constructor(
    private readonly store: DrizzleService,
    private readonly pages: PaymentPagesRepository,
    config: AppConfigService,
    private readonly effects: OrderEffectsService,
  ) {
    super(store, readWallets(config.env.CRYPTO_WALLETS), !!config.env.CRYPTO_RATE_URL);
    this.rates = new CryptoRates(config.env.CRYPTO_RATE_URL);
    this.keepWarm = config.env.NODE_ENV === 'production' && !config.env.CRYPTO_RATE_URL;
  }
  onModuleInit() {
    if (!this.keepWarm) return;
    const refresh = () => {
      void this.refreshMarkets().catch(() => {
        /* On-demand pricing remains available during database recovery. */
      });
    };
    refresh();
    this.refreshTimer = setInterval(refresh, 60_000);
    this.refreshTimer.unref();
  }
  private async refreshMarkets() {
    // Only public symbols leave the API. No wallet, page or merchant details are sent.
    const { rows } = await this.store.pool.query<{ asset: string }>(`
      SELECT DISTINCT split_part(route, ':', 1) AS asset
      FROM crypto_sources s
      JOIN merchants m ON m.id=s.merchant_id
      CROSS JOIN LATERAL jsonb_array_elements_text((s.allowed->'iran') || (s.allowed->'international')) AS t(route)
      WHERE m.status='active' AND m.deleted_at IS NULL
      AND EXISTS (SELECT 1 FROM payment_pages p WHERE p.merchant_id=s.merchant_id
        AND p.active AND p.crypto_approved_by IS NOT NULL)`);
    if (!this.refreshTimer) return;
    for (const row of rows) {
      const asset = symbolSchema.safeParse(row.asset);
      if (asset.success) this.rates.warm(asset.data);
    }
  }
  onModuleDestroy() {
    clearInterval(this.refreshTimer);
    this.refreshTimer = undefined;
    this.rates.close();
  }
  warmRates(assets: Asset[]) {
    for (const asset of new Set(assets)) this.rates.warm(asset);
  }
  private async market(asset: Asset) {
    return this.rates.read(asset).catch(() => {
      throw new ServiceUnavailableException('No fresh market rate');
    });
  }
  async previewRate(pageId: string, query: unknown) {
    const params = quoteSchema.pick({ asset: true, source: true }).safeParse(query);
    if (!params.success) throw new BadRequestException();
    const { asset, source } = params.data;
    const available = await this.options(pageId);
    if (!available.some((o) => o.asset === asset && o.sources.includes(source)))
      throw new NotFoundException();
    const price = await this.market(asset);
    return {
      asset,
      rate_rial: String(price.rate),
      timestamp_ms: price.timestamp,
      provider: price.source,
    };
  }
  async options(pageId: string) {
    const page = await this.pages.findByPublicId(pageId);
    if (!page?.active || !page.cryptoApprovedBy) return [];
    const settings = await this.settings(page.merchantId);
    return settings.assets
      .map((key) => ({
        asset: routeInfo(key).asset,
        network: routeInfo(key).network,
        sources: sourceSchema.options.filter((s) => settings.allowed[s].includes(key)),
      }))
      .filter((a) => a.sources.length);
  }
  async quote(pageId: string, body: unknown) {
    const input = quoteSchema.safeParse(body);
    if (!input.success) throw new BadRequestException();
    const { asset, source, amount_rial } = input.data;
    const page = await this.pages.findByPublicId(pageId);
    if (!page?.active || !page.cryptoApprovedBy) throw new NotFoundException();
    const settings = await this.settings(page.merchantId);
    const wallet = selectWallet(settings, input.data);
    const amount = BigInt(amount_rial);
    if (amount < page.minAmountRial || (page.maxAmountRial !== null && amount > page.maxAmountRial))
      throw new BadRequestException();
    const { totalRial } = grossUpForFeeRial(
      amount,
      await this.pages.findFeePercent(page.merchantId),
    );
    const price = await this.market(asset);
    return this.reserve(wallet, source, page, settings.revision, { amount_rial, totalRial, price });
  }
  private async reserve(
    wallet: ReturnType<typeof readWallets>[number],
    source: z.infer<typeof sourceSchema>,
    page: { id: string; merchantId: string },
    revision: string | null,
    { amount_rial, totalRial, price }: { amount_rial: number; totalRial: bigint; price: Rate },
  ) {
    const { rate } = price;
    const { asset } = wallet;
    const { network, key, decimals, master } = depositTerms(wallet);
    // Reuse a quote only across disjoint block-time windows. Keep expired rows for delayed TXIDs.
    await this.store.pool.query(
      'UPDATE crypto_deposits SET reserved=false WHERE reserved AND asset=$1 AND merchant_id=$2 AND expires_at<now()',
      [asset, page.merchantId],
    );
    const pool = wallet.addresses[source];
    const first = chooseSlot(pool);
    for (let i = 0; i < 32; i++) {
      const slot = (first + i) % pool.length;
      const address = pool[slot];
      if (!address) throw new ServiceUnavailableException();
      const units = atomicQuote(totalRial, rate, asset, Math.floor(i / pool.length), decimals);
      if (!units) break;
      const result = await this.store.pool.query<{ id: string; expires_at: Date }>(reserveSql, [
        page.id,
        page.merchantId,
        source,
        slot + 1,
        asset,
        network,
        address,
        units.toString(),
        decimals,
        amount_rial,
        totalRial.toString(),
        rate.toString(),
        master ?? null,
        key,
        revision,
      ]);
      if (result.rows[0])
        return {
          ...result.rows[0],
          source,
          asset,
          network,
          master: wallet.master,
          address,
          amount: displayAmount(String(units), decimals),
          gross_rial: String(totalRial),
          rate_rial: String(rate),
          timestamp_ms: price.timestamp,
          provider: price.source,
        };
    }
    throw new ConflictException('No unique amount available');
  }
  async claim(pageId: string, body: unknown) {
    const input = claimSchema.safeParse(body);
    if (!input.success) throw new BadRequestException();
    const { id, txid } = input.data;
    const {
      rows: [row],
    } = await this.store.pool.query<Deposit & { status: string; txid: string | null }>(
      `SELECT d.* FROM crypto_deposits d JOIN payment_pages p ON d.page_id=p.id AND p.merchant_id=d.merchant_id
 WHERE d.id=$1 AND p.public_id=$2 AND d.authorized_by IS NOT NULL`,
      [id, pageId],
    );
    if (!row) throw new NotFoundException();
    if (row.txid === txid) return { status: row.status };
    if (row.txid) throw new ConflictException();
    let matched = false;
    try {
      matched = await confirmed(row, txid);
    } catch (error) {
      if (!(error instanceof z.ZodError))
        throw new ServiceUnavailableException('Chain unavailable');
    }
    if (!matched) return { status: 'unconfirmed' };
    try {
      const result = await this.store.pool.query(
        "UPDATE crypto_deposits SET txid=$1,status='review' WHERE id=$2 AND status='waiting' AND txid IS NULL AND authorized_by IS NOT NULL",
        [txid, id],
      );
      if (!result.rowCount) throw new ConflictException();
    } catch (error) {
      if ((error as { code?: string }).code === '23505') throw new ConflictException();
      throw error;
    }
    return { status: 'review' };
  }
  async list(merchant: string) {
    const { rows } = await this.store.pool.query<{ amount_atomic: string; decimals: number }>(
      `SELECT d.id, o.id AS order_id,p.title,d.source,d.wallet_slot,d.asset,d.network,d.token_master,d.address,d.amount_atomic,d.decimals,d.net_rial,d.txid,d.status,d.created_at,d.review_note
 FROM crypto_deposits d JOIN payment_pages p ON p.id=d.page_id LEFT JOIN orders o ON o.crypto_deposit_id=d.id
 WHERE d.merchant_id=$1 AND d.txid IS NOT NULL ORDER BY (d.status='review') DESC,d.created_at DESC LIMIT 200`,
      [merchant],
    );
    return rows.map((r) => ({ ...r, amount: displayAmount(r.amount_atomic, r.decimals) }));
  }
  async review(merchant: string, user: string, body: unknown) {
    const input = decision.safeParse(body);
    if (!input.success) throw new BadRequestException();
    return settleDeposit(this.store, this.effects, merchant, user, input.data);
  }
}
