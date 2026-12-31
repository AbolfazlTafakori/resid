import { WebhookDeliveryProcessor } from '../../src/worker/webhook-delivery.processor';
import { sealSecret, hmacSha256Hex } from '@resid/shared/server';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { CryptoService } from '../../src/modules/payment-pages/crypto.service';
import { PaymentPagesRepository } from '../../src/modules/payment-pages/payment-pages.repository';
import { OrdersRepository } from '../../src/modules/orders/orders.repository';
import { webhookEventEnvelopeSchema } from '@resid/shared';

const pg = new PGlite();
const merchant = randomUUID(),
  owner = randomUUID(),
  admin = randomUUID(),
  id = randomUUID();
const pool = {
  query: async (sql: string, args: unknown[]) => {
    const r = await pg.query(sql, args);
    return { ...r, rowCount: r.affectedRows };
  },
};
const store = { db: drizzle(pg), pool } as never;
const pages = new PaymentPagesRepository(store);
const effects = {
  enqueueCryptoWebhooks: vi.fn(),
  recordOrderPaid: vi.fn(),
};
const service = new CryptoService(
  store,
  pages,
  { env: { CRYPTO_WALLETS: '[]', CRYPTO_RATE_URL: 'https://example.test' } } as never,
  effects as never,
);
const addresses = ['1', '2', '3', '4'].map((x) => '0x' + x.repeat(40));
const body = { asset: 'USDT', network: 'BEP20', amount_rial: 5000000, source: 'iran' };
const txid = 'ab'.repeat(32);
beforeAll(async () => {
  const folder = resolve('../../packages/db/drizzle');
  for (const name of readdirSync(folder)
    .filter((n) => n.endsWith('.sql'))
    .sort()) {
    await pg.exec(readFileSync(resolve(folder, name), 'utf8'));
  }
  await pg.exec(`
    INSERT INTO users(id,email,password_hash,role) VALUES ('${owner}','o@example.test','unused','owner'),('${admin}','a@example.test','unused','owner');
    INSERT INTO merchants(id,name,slug) VALUES ('${merchant}','TEST','testing');
    INSERT INTO merchant_users(user_id,merchant_id,role) VALUES ('${owner}','${merchant}','owner'),('${admin}','${merchant}','admin');
    INSERT INTO payment_pages(id,public_id,title,merchant_id) VALUES ('${id}','demo','test','${merchant}'),(gen_random_uuid(),'other','test2','${merchant}');
    INSERT INTO webhook_endpoints(merchant_id,events,url,secret_encrypted) VALUES ('${merchant}','{order.paid}','https://example.test','test');
  `);
}, 30000);
afterAll(async () => {
  vi.unstubAllGlobals();
  await pg.close();
});

async function setup() {
  const initial = await service.settings(merchant);
  expect(initial.allowed).toEqual({ iran: [], international: [] });
  const wallet = { key: 'USDT:BEP20', addresses, revision: null };
  await expect(service.saveWallet(merchant, admin, wallet)).rejects.toMatchObject({ status: 403 });
  const saved = await service.saveWallet(merchant, owner, wallet);
  expect(saved.allowed.iran).toEqual([]);
  await expect(
    service.saveSettings(merchant, owner, {
      revision: null,
      iran: ['USDT:BEP20'],
      international: [],
    }),
  ).rejects.toMatchObject({ status: 409 });
  await service.saveSettings(merchant, owner, {
    revision: saved.revision,
    iran: ['USDT:BEP20'],
    international: [],
  });
  expect(await service.options('demo')).toEqual([]);
  await expect(service.quote('demo', body)).rejects.toMatchObject({ status: 404 });
  await expect(service.authorizePage(merchant, admin, id, { enabled: true })).rejects.toMatchObject(
    { status: 403 },
  );
  await service.authorizePage(merchant, owner, id, { enabled: true });
  expect(await service.options('demo')).toEqual([
    { asset: 'USDT', network: 'BEP20', sources: ['iran'] },
  ]);
  expect(await service.options('other')).toEqual([]);
  await expect(service.quote('other', body)).rejects.toMatchObject({ status: 404 });
}
async function checkDelivery() {
  const key = 'aa'.repeat(32);
  await pg.query('UPDATE webhook_endpoints SET secret_encrypted=$1', [sealSecret('fixture', key)]);
  const worker = new WebhookDeliveryProcessor(
    store,
    { env: { APP_ENCRYPTION_KEY: key, NODE_ENV: 'test' } } as never,
    { info: vi.fn() } as never,
    { incCounter: vi.fn() } as never,
  );
  const queue = { enqueueWebhookDelivery: vi.fn() };
  await pg.exec("UPDATE webhook_deliveries SET created_at=now()-interval '3 minutes'");
  await worker.requeueMissingCryptoDeliveries(queue as never);
  const result = await pg.query<{ id: string; event_id: string }>(
    'SELECT id,event_id FROM webhook_deliveries',
  );
  const row = result.rows[0]!;
  expect(queue.enqueueWebhookDelivery).toHaveBeenCalledWith(row.id, 0, true, true);
  const send = vi.fn(
    async (_: string, options: { body: string; headers: Record<string, string> }) => {
      const timestamp = options.headers['X-Resid-Timestamp'];
      if (!timestamp) throw new Error('Missing webhook timestamp');
      expect(options.headers['X-Resid-Signature']).toBe(
        'sha256=' + hmacSha256Hex(timestamp + '.' + options.body, 'fixture'),
      );
      expect(options.headers['X-Resid-Event-Id']).toBe(row.event_id);
      return Response.json({ ok: true });
    },
  );
  vi.stubGlobal('fetch', send);
  await worker.processDelivery(row.id);
  await worker.processDelivery(row.id);
  expect(send).toHaveBeenCalledTimes(1);
  expect((await pg.query('SELECT status FROM webhook_deliveries')).rows).toEqual([
    { status: 'sent' },
  ]);
}
async function match() {
  vi.stubGlobal('fetch', async () =>
    Response.json({ asset: 'USDT', rate_rial: 1000000, timestamp_ms: Date.now() }),
  );
  const q = await service.quote('demo', body);
  expect(addresses.slice(0, 2)).toContain(q.address);
  await service.authorizePage(merchant, owner, id, { enabled: false });
  await expect(service.quote('demo', body)).rejects.toMatchObject({ status: 404 });
  const hash = '0x' + txid,
    blockHash = '0x12';
  const event = {
    address: '0x55d398326f99059ff775485246999027b3197955',
    topics: [
      '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef',
      '0x' + 'ff'.repeat(20).padStart(64, '0'),
      '0x' + q.address.slice(2).padStart(64, '0'),
    ],
    data: '0x' + (5n * 10n ** 18n).toString(16).padStart(64, '0'),
  };
  const rpc: Record<string, unknown> = {
    eth_chainId: '0x38',
    eth_getTransactionByHash: {
      hash,
      from: '0x' + 'ff'.repeat(20),
      to: event.address,
      value: '0x0',
      blockHash,
      blockNumber: '0x1',
    },
    eth_getTransactionReceipt: { transactionHash: hash, status: '0x1', blockHash, logs: [event] },
    eth_blockNumber: '0x60',
    eth_getBlockByNumber: {
      hash: blockHash,
      timestamp: '0x' + Math.ceil(Date.now() / 1000).toString(16),
    },
  };
  vi.stubGlobal('fetch', async (_: string, opt: { body: string }) =>
    Response.json({ result: rpc[(JSON.parse(opt.body) as { method: string }).method] }),
  );
  expect(await service.claim('demo', { id: q.id, txid: hash.toUpperCase() })).toEqual({
    status: 'review',
  });
  expect(await service.claim('demo', { id: q.id, txid })).toEqual({ status: 'review' });
  await expect(service.claim('other', { id: q.id, txid })).rejects.toMatchObject({ status: 404 });
  return q.id;
}
it('guards each page, honors previously issued quotes and commits one paid order with one webhook', async () => {
  await setup();
  const deposit = await match();
  const decision = { id: deposit, status: 'approved', note: 'reviewed' };
  await expect(service.review(randomUUID(), owner, decision)).rejects.toMatchObject({
    status: 409,
  });
  await pg.exec("ALTER TABLE events ADD CONSTRAINT force_failure CHECK (event <> 'order.paid')");
  await expect(service.review(merchant, owner, decision)).rejects.toThrow();
  expect((await pg.query('SELECT status FROM crypto_deposits')).rows).toEqual([
    { status: 'review' },
  ]);
  expect((await pg.query('SELECT id FROM orders')).rows).toHaveLength(0);
  expect(effects.enqueueCryptoWebhooks).not.toHaveBeenCalled();
  await pg.exec('ALTER TABLE events DROP CONSTRAINT force_failure');
  const results = await Promise.allSettled([
    service.review(merchant, owner, decision),
    service.review(merchant, owner, decision),
  ]);
  expect(results.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
  const rows = await pg.query<{ id: string }>(
    "SELECT id FROM orders WHERE card_id IS NULL AND status='paid' AND crypto_deposit_id=$1",
    [deposit],
  );
  expect(rows.rows).toHaveLength(1);
  await checkDelivery();
  const orderId = rows.rows[0]!.id;
  expect(
    (await new OrdersRepository(store).findByIdScoped(orderId, [merchant]))?.order.netRial,
  ).toBe(5000000n);
  const deliveries = await pg.query<{ payload: unknown }>('SELECT payload FROM webhook_deliveries');
  expect(deliveries.rows).toHaveLength(1);
  expect(webhookEventEnvelopeSchema.parse(deliveries.rows[0]?.payload)).toMatchObject({
    event: 'order.paid',
    data: { order_id: orderId, crypto: { txid, network: 'BEP20' } },
  });
  expect(effects.enqueueCryptoWebhooks).toHaveBeenCalledTimes(1);
  expect(await service.claim('demo', { id: deposit, txid })).toEqual({ status: 'approved' });
  await checkReplay(deposit);
  await service.authorizePage(merchant, owner, id, { enabled: true });
  expect(await service.options('demo')).toHaveLength(1);
  await pages.setActive(id, false);
  await pages.setActive(id, true);
  expect(await service.options('demo')).toEqual([]);
}, 30000);

async function checkReplay(deposit: string) {
  const copy = randomUUID();
  await pg.query(
    `INSERT INTO crypto_deposits(id,page_id,merchant_id,source,wallet_slot,asset,network,address,amount_atomic,decimals,net_rial,gross_rial,rate_rial,expires_at,authorized_by,reserved)
    SELECT $1,page_id,merchant_id,source,wallet_slot,asset,network,address,amount_atomic,decimals,net_rial,gross_rial,rate_rial,expires_at,authorized_by,false FROM crypto_deposits WHERE id=$2`,
    [copy, deposit],
  );
  await expect(
    pg.query("UPDATE crypto_deposits SET txid=$1,status='review' WHERE id=$2", [txid, copy]),
  ).rejects.toMatchObject({ code: '23505' });
  await expect(
    pg.query("UPDATE crypto_deposits SET txid=$1,status='review' WHERE id=$2", [
      txid.toUpperCase(),
      copy,
    ]),
  ).rejects.toMatchObject({ code: '23514' });
  await pg.query("UPDATE crypto_deposits SET txid=$1,status='review' WHERE id=$2", [
    'f'.repeat(64),
    copy,
  ]);
  await service.review(merchant, owner, { id: copy, status: 'held', note: 'test hold' });
  await expect(
    service.review(merchant, owner, { id: copy, status: 'approved', note: 'retry hold' }),
  ).rejects.toMatchObject({ status: 409 });
  expect((await pg.query('SELECT id FROM orders')).rows).toHaveLength(1);
  expect((await pg.query('SELECT id FROM events')).rows).toHaveLength(1);
}

it('supports independent address counts, source isolation and editing after a quote', async () => {
  const shop = randomUUID(),
    page = randomUUID(),
    publicId = 'wallet-test';
  await pg.exec(`
   INSERT INTO merchants(id,name,slug) VALUES ('${shop}','TEST2','wallet-test');
   INSERT INTO merchant_users(user_id,merchant_id,role) VALUES ('${owner}','${shop}','owner');
   INSERT INTO payment_pages(id,public_id,title,merchant_id) VALUES ('${page}','${publicId}','wallet-test','${shop}');
 `);
  vi.stubGlobal('fetch', async () =>
    Response.json({ asset: 'USDT', rate_rial: 1000000, timestamp_ms: Date.now() }),
  );
  const key = 'USDT:BEP20';
  const slots = ['5', '6', '7', '8', '9', 'a', 'b', 'c'].map((x) => '0x' + x.repeat(40));
  const edit = async (iran: string[], international: string[]) =>
    service.saveWallet(shop, owner, {
      key,
      addresses: { iran, international },
      revision: (await service.settings(shop)).revision,
    });
  const enable = async (iran: boolean, international: boolean) =>
    service.saveSettings(shop, owner, {
      iran: iran ? [key] : [],
      international: international ? [key] : [],
      revision: (await service.settings(shop)).revision,
    });
  const quote = (source: string) => service.quote(publicId, { ...body, source });
  const local = slots.slice(0, 1),
    foreign = slots.slice(1, 4);
  await expect(edit(local, local)).rejects.toMatchObject({ status: 400 });
  await expect(edit(local, [...foreign, ...foreign])).rejects.toMatchObject({ status: 400 });
  await expect(edit(local, ['invalid'])).rejects.toMatchObject({ status: 400 });
  const initial = await edit(local, foreign);
  expect(initial.allowed).toEqual({ iran: [], international: [] });
  await enable(true, true);
  expect(await service.options(publicId)).toEqual([]);
  await service.authorizePage(shop, owner, page, { enabled: true });
  const first = await quote('iran');
  expect(first.address).toBe(local[0]);
  const second = await quote('iran');
  expect(second.address).toBe(local[0]);
  expect(second.amount).not.toBe(first.amount);
  const all = new Set<string>();
  for (let i = 0; i < 3; i++) all.add((await quote('international')).address);
  expect(all).toEqual(new Set(foreign));
  expect((await edit([], foreign)).allowed).toEqual({ iran: [], international: [key] });
  await expect(enable(true, true)).rejects.toMatchObject({ status: 400 });
  await expect(quote('iran')).rejects.toMatchObject({ status: 400 });
  expect(await service.options(publicId)).toEqual([
    { asset: 'USDT', network: 'BEP20', sources: ['international'] },
  ]);
  await edit(slots, []);
  await enable(true, false);
  await expect(quote('international')).rejects.toMatchObject({ status: 400 });
  const used = new Set<string>();
  for (let i = 0; i < 8; i++)
    used.add((await service.quote(publicId, { ...body, amount_rial: 7700000 })).address);
  expect(used).toEqual(new Set(slots));
  const cleared = await edit([], []);
  expect(cleared.wallets).toEqual([]);
  expect(cleared.allowed).toEqual({ iran: [], international: [] });
  expect(await service.options(publicId)).toEqual([]);
  expect(
    (await pg.query('SELECT address,status FROM crypto_deposits WHERE id=$1', [first.id])).rows,
  ).toEqual([{ address: local[0], status: 'waiting' }]);
  expect(await service.list(shop)).toEqual([]);
}, 30000);
