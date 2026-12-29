import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { auditLog, cryptoSources, paymentPages } from '@resid/db';
import { and, eq, sql } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { DrizzleService } from '../../common/db/drizzle.service';
import type { OutboxTx } from '../../common/events/outbox-event.util';
import { readWallets, routeKey, routeInfo, routeSchema } from './crypto-policy';

const limits = z
  .object({
    iran: z.array(routeSchema).max(routeSchema.options.length),
    international: z.array(routeSchema).max(routeSchema.options.length),
  })
  .strict();
const selection = limits.extend({ revision: z.uuid().nullable() });
const edit = z
  .object({
    revision: z.uuid().nullable(),
    key: routeSchema,
    addresses: z.array(z.string().trim().min(1).max(100)).length(4),
    master: z.string().optional(),
    decimals: z.number().optional(),
  })
  .strict();
type SettingsRow = { wallets: unknown[]; allowed: unknown; revision: string };
type Wallet = ReturnType<typeof readWallets>[number];

function validateAllowed(allowed: z.infer<typeof limits>, assets: z.infer<typeof routeSchema>[]) {
  for (const list of Object.values(allowed)) {
    if (new Set(list).size !== list.length || list.some((k) => !assets.includes(k)))
      throw new BadRequestException();
  }
}

async function lockOwner(tx: OutboxTx, merchant: string, user: string) {
  const result = await tx.execute(sql`
    SELECT u.id FROM users u JOIN merchant_users mu ON u.id=mu.user_id
    JOIN merchants m ON m.id=mu.merchant_id
    WHERE m.id=${merchant} AND u.id=${user} AND u.role='owner' AND mu.role='owner'
    AND m.status='active' AND m.deleted_at IS NULL AND u.status='active' FOR SHARE`);
  if (!result.rows.length) throw new ForbiddenException();
}

export class CryptoSettings {
  constructor(
    private readonly db: DrizzleService,
    private readonly fixed: Wallet[],
    private readonly hasRateFeed: boolean,
  ) {}
  private resolve(merchant: string, row?: SettingsRow) {
    const saved = readWallets(JSON.stringify(row?.wallets ?? []));
    const fixed = this.fixed.filter((w) => w.merchant === merchant);
    const wallets = readWallets(JSON.stringify([...fixed, ...saved])).filter(
      (w) => w.merchant === merchant,
    );
    const assets = wallets.filter((w) => w.asset !== 'GRAM' || this.hasRateFeed).map(routeKey);
    const current = row ? limits.parse(row.allowed) : { iran: [], international: [] };
    return {
      assets,
      wallets,
      routes: assets.map(routeInfo),
      revision: row?.revision ?? null,
      catalog: routeSchema.options.map((key) => ({
        ...routeInfo(key),
        fixed: fixed.some((w) => routeKey(w) === key),
        wallet: wallets.find((w) => routeKey(w) === key),
        needsFeed: key === 'GRAM' && !this.hasRateFeed,
      })),
      allowed: {
        iran: assets.filter((a) => current.iran.includes(a)),
        international: assets.filter((a) => current.international.includes(a)),
      },
    };
  }
  async settings(merchant: string) {
    const { rows } = await this.db.pool.query<SettingsRow>(
      'SELECT wallets,allowed,revision FROM crypto_sources WHERE merchant_id=$1',
      [merchant],
    );
    return this.resolve(merchant, rows[0]);
  }
  async authorizePage(merchant: string, user: string, page: string, body: unknown) {
    const parsed = z.object({ enabled: z.boolean() }).strict().safeParse(body);
    if (!parsed.success) throw new BadRequestException();
    const { enabled } = parsed.data;
    return this.db.db.transaction(async (tx) => {
      await lockOwner(tx, merchant, user);
      const [row] = await tx
        .update(paymentPages)
        .set({
          cryptoApprovedBy: enabled ? user : null,
          cryptoApprovedAt: enabled ? new Date() : null,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(paymentPages.id, page),
            eq(paymentPages.merchantId, merchant),
            enabled ? eq(paymentPages.active, true) : undefined,
          ),
        )
        .returning({ id: paymentPages.id });
      if (!row) throw new NotFoundException();
      await tx.insert(auditLog).values({
        merchantId: merchant,
        actorUserId: user,
        action: enabled ? 'crypto.page.enable' : 'crypto.page.disable',
        entity: 'payment_page',
        entityId: page,
        after: { enabled },
      });
      return { id: page, crypto_enabled: enabled };
    });
  }
  async saveSettings(merchant: string, user: string, body: unknown) {
    const parsed = selection.safeParse(body);
    if (!parsed.success) throw new BadRequestException();
    const { revision, ...allowed } = parsed.data;
    return this.write(merchant, user, revision, { allowed });
  }
  async saveWallet(merchant: string, user: string, body: unknown) {
    const parsed = edit.safeParse(body);
    if (!parsed.success) throw new BadRequestException();
    return this.write(merchant, user, parsed.data.revision, { wallet: parsed.data });
  }
  private async write(
    merchant: string,
    user: string,
    revision: string | null,
    change: { wallet: z.infer<typeof edit> } | { allowed: z.infer<typeof limits> },
  ) {
    return this.db.db.transaction(async (tx) => {
      await lockOwner(tx, merchant, user);
      // Configuration writes are rare. Serialize address ownership checks across shops.
      await tx.execute(sql`SELECT pg_advisory_xact_lock(10458903)`);
      const [row] = await tx
        .select()
        .from(cryptoSources)
        .where(eq(cryptoSources.merchantId, merchant))
        .for('update');
      const current = this.resolve(merchant, row);
      if (revision !== current.revision) throw new ConflictException('Reload wallet settings');
      let wallets = row?.wallets ?? [];
      let allowed = current.allowed;
      if ('wallet' in change) {
        const { key } = change.wallet;
        wallets = await this.replaceWallet(tx, merchant, wallets, change.wallet);
        allowed = {
          iran: allowed.iran.filter((k) => k !== key),
          international: allowed.international.filter((k) => k !== key),
        };
      } else {
        allowed = change.allowed;
        validateAllowed(allowed, current.assets);
      }
      const update = {
        wallets,
        allowed,
        updatedBy: user,
        updatedAt: new Date(),
        revision: randomUUID(),
      };
      await tx
        .insert(cryptoSources)
        .values({ merchantId: merchant, ...update })
        .onConflictDoUpdate({ target: cryptoSources.merchantId, set: update });
      await tx.insert(auditLog).values({
        merchantId: merchant,
        actorUserId: user,
        entity: 'crypto_sources',
        entityId: merchant,
        action: 'wallet' in change ? 'crypto.wallet.save' : 'crypto.sources.save',
        after: {
          allowed,
          revision: update.revision,
          ...('wallet' in change ? { key: change.wallet.key } : {}),
        },
      });
      return this.resolve(merchant, update);
    });
  }
  private async replaceWallet(
    tx: OutboxTx,
    merchant: string,
    existing: unknown[],
    input: z.infer<typeof edit>,
  ) {
    const { asset, network, key } = routeInfo(input.key);
    const others = await tx
      .select({ wallets: cryptoSources.wallets })
      .from(cryptoSources)
      .where(sql`${cryptoSources.merchantId} <> ${merchant}`);
    const wallets = readWallets(JSON.stringify(existing)).filter((w) => routeKey(w) !== key);
    try {
      const [next] = readWallets(
        JSON.stringify([
          {
            merchant,
            asset,
            network,
            addresses: input.addresses,
            master: input.master,
            decimals: input.decimals,
          },
        ]),
      );
      if (!next) throw new BadRequestException();
      wallets.push(next);
      readWallets(JSON.stringify([...this.fixed, ...others.flatMap((o) => o.wallets), ...wallets]));
    } catch {
      throw new BadRequestException('Invalid or conflicting wallet addresses');
    }
    return wallets;
  }
}
