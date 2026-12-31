import crypto from 'node:crypto';
import http from 'node:http';
import type { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { cards, inboundMessages, orders, reportViewers } from '@resid/db';
import { runMigrations } from '@resid/db/migrate';
import { seedDatabase, type SeedOutput } from '@resid/db/seed';
import { ERROR_CODES } from '@resid/shared';
import { hmacSha256Hex } from '@resid/shared/server';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { RedisContainer, type StartedRedisContainer } from '@testcontainers/redis';
import cookieParser from 'cookie-parser';
import { eq, inArray } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../../src/app.module';
import { DrizzleService } from '../../src/common/db/drizzle.service';
import { RedisService } from '../../src/common/redis/redis.service';
import { ProblemDetailsFilter } from '../../src/common/filters/problem-details.filter';
import { generateTotpCode } from '../../src/modules/auth/totp.util';

interface Shop {
  id: string;
  name: string;
  keyId: string;
  keySecret: string;
}

interface Order {
  order_id: string;
  total_amount_rial: number;
}

interface SalesReport {
  shop: { merchant_id: string; paid_count: number; gross_rial: number; reversed_count: number };
  recent_sales: Array<{ order_ref: string }>;
}

describe('shops of one owner on the same bank account', () => {
  let postgres: StartedPostgreSqlContainer;
  let redis: StartedRedisContainer;
  let webhookServer: http.Server;
  let app: INestApplication;
  let drizzle: DrizzleService;
  let seeded: SeedOutput;
  let apiUrl = '';
  let ownerToken = '';
  let bookshop: Shop;
  let cafe: Shop;
  let cardId = '';
  let phone: { uuid: string; secret: string };
  const webhooks: Array<{ shop: string; event: string; ref: string | undefined }> = [];

  // eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters -- names the reply
  async function call<T>(method: string, path: string, body?: unknown, token = ownerToken) {
    const res = await fetch(`${apiUrl}${path}`, {
      method,
      headers: {
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    return { status: res.status, json: (await res.json()) as T };
  }

  async function signInOwner(): Promise<void> {
    const credentials = { email: seeded.adminEmail, password: seeded.adminPassword };
    const first = await call<{ access_token: string }>('POST', '/v1/admin/auth/login', credentials, '');
    const token = first.json.access_token;
    const password = `Owner#${crypto.randomBytes(8).toString('hex')}!9`;
    const change = { current_password: seeded.adminPassword, new_password: password };
    await call('POST', '/v1/admin/auth/change-password', change, token);
    const totp = await call<{ secret: string }>('POST', '/v1/admin/auth/totp/setup', undefined, token);
    const code = generateTotpCode(totp.json.secret);
    await call('POST', '/v1/admin/auth/totp/verify', { code }, token);
    const login = await call<{ access_token: string }>(
      'POST',
      '/v1/admin/auth/login',
      { email: seeded.adminEmail, password, totp_code: generateTotpCode(totp.json.secret) },
      '',
    );
    expect(login.status).toBe(200);
    ownerToken = login.json.access_token;
  }

  async function openShop(slug: string, name: string): Promise<Shop> {
    const { port } = webhookServer.address() as { port: number };
    const shop = await call<{ id: string }>('POST', '/v1/admin/merchants', {
      name,
      slug,
      webhook_url: `http://127.0.0.1:${port}/${slug}`,
    });
    expect(shop.status).toBe(201);
    const key = await call<{ key_id: string; key_secret: string }>(
      'POST',
      `/v1/admin/merchants/${shop.json.id}/api-keys`,
      { scopes: ['orders:read', 'orders:write'] },
    );
    expect(key.status).toBe(201);
    return { id: shop.json.id, name, keyId: key.json.key_id, keySecret: key.json.key_secret };
  }

  async function order(shop: Shop, ref: string, amount: number, onCard?: string) {
    const body = JSON.stringify({
      merchant_order_ref: ref,
      base_amount_rial: amount,
      ...(onCard ? { card_id: onCard } : {}),
    });
    const ts = String(Math.floor(Date.now() / 1000));
    const res = await fetch(`${apiUrl}/v1/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Api-Id': shop.keyId,
        'X-Timestamp': ts,
        'X-Signature': hmacSha256Hex(`${body}${ts}`, shop.keySecret),
      },
      body,
    });
    return { status: res.status, json: (await res.json()) as Order };
  }

  async function report(text: string) {
    const body = JSON.stringify({
      source: 'sms',
      sender: 'BankMelli',
      package_name: null,
      body: text,
      bank_ts: new Date().toISOString(),
    });
    const ts = String(Math.floor(Date.now() / 1000));
    const nonce = crypto.randomUUID();
    const res = await fetch(`${apiUrl}/v1/ingest`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Device-Id': phone.uuid,
        'X-Timestamp': ts,
        'X-Nonce': nonce,
        'X-Signature': hmacSha256Hex(`${ts}${nonce}${body}`, phone.secret),
      },
      body,
    });
    expect(res.status).toBe(200);
    return (await res.json()) as { match: boolean; order_id: string | null; inbound_id: string };
  }

  const deposit = (amount: number, note = '') =>
    report(`بانک ملی ایران\nانتقال به کارت *2222\nمبلغ: ${amount} ریال${note}`);

  async function statusOf(orderId: string) {
    const [row] = await drizzle.db.select().from(orders).where(eq(orders.id, orderId));
    return row?.status;
  }

  async function waitForWebhook(ref: string) {
    const deadline = Date.now() + 10_000;
    while (Date.now() < deadline) {
      const hit = webhooks.find((hook) => hook.ref === ref);
      if (hit) return hit;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    throw new Error(`No webhook arrived for ${ref}`);
  }

  const share = (merchantIds: string[]) =>
    call<{ shared_with: Array<{ merchant_id: string }>; code?: string }>(
      'PUT',
      `/v1/admin/merchants/${bookshop.id}/cards/${cardId}/shares`,
      { merchant_ids: merchantIds },
    );

  beforeAll(async () => {
    webhookServer = http.createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on('data', (chunk: Buffer) => chunks.push(chunk));
      req.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        const payload = JSON.parse(text) as { event?: string };
        const ref = /"merchant_order_ref":"([^"]+)"/.exec(text)?.[1];
        webhooks.push({ shop: (req.url ?? '').slice(1), event: payload.event ?? '', ref });
        res.end('{"ok":true}');
      });
    });
    await new Promise<void>((resolve) => webhookServer.listen(0, '127.0.0.1', resolve));

    [postgres, redis] = await Promise.all([
      new PostgreSqlContainer('postgres:16-alpine').start(),
      new RedisContainer('redis:7-alpine').start(),
    ]);
    const dbUrl = postgres.getConnectionUri();
    process.env.DATABASE_URL = dbUrl;
    process.env.REDIS_URL = `redis://${redis.getHost()}:${redis.getMappedPort(6379)}`;
    process.env.APP_ENCRYPTION_KEY = 'shared-cards-integration-key-32bytes';
    process.env.RUN_WORKERS = 'true';
    process.env.LOG_LEVEL = 'silent';
    await runMigrations(dbUrl);
    seeded = await seedDatabase(dbUrl, process.env.APP_ENCRYPTION_KEY);

    app = await NestFactory.create(AppModule, { rawBody: true, logger: ['error'], abortOnError: false });
    app.use(cookieParser());
    app.useGlobalFilters(new ProblemDetailsFilter());
    await app.listen(0, '127.0.0.1');
    drizzle = app.get(DrizzleService);
    const { port } = (app.getHttpServer() as http.Server).address() as { port: number };
    apiUrl = `http://127.0.0.1:${port}`;

    await signInOwner();
    bookshop = await openShop('bookshop', 'کتاب‌فروشی');
    cafe = await openShop('cafe', 'کافه');

    const card = await call<{ id: string }>('POST', `/v1/admin/merchants/${bookshop.id}/cards`, {
      bank_code: 'melli',
      card_number: '6037997511112222',
      sheba: '',
      account_number: '0101234567001',
      owner_name: 'صاحب فروشگاه‌ها',
    });
    expect(card.status).toBe(201);
    cardId = card.json.id;
    const device = await call<{ pairing_code: string }>(
      'POST',
      `/v1/admin/merchants/${bookshop.id}/devices`,
      { card_id: cardId, label: 'گوشی صندوق' },
    );
    expect(device.status).toBe(201);
    const uuid = `shared-phone-${Date.now()}`;
    const pair = { pairing_code: device.json.pairing_code, device_uuid: uuid };
    const paired = await call<{ device_secret: string }>('POST', '/v1/device/pair', pair, '');
    expect(paired.status).toBe(200);
    phone = { uuid, secret: paired.json.device_secret };
  });

  beforeEach(async () => {
    await app.get(RedisService).client.flushdb();
    expect((await share([cafe.id])).status).toBe(200);
  });

  afterAll(async () => {
    const appToClose = app as INestApplication | undefined;
    const webhookServerToClose = webhookServer as http.Server | undefined;
    const postgresToStop = postgres as StartedPostgreSqlContainer | undefined;
    const redisToStop = redis as StartedRedisContainer | undefined;
    if (appToClose) await appToClose.close();
    if (webhookServerToClose) await new Promise<void>((resolve) => webhookServerToClose.close(() => resolve()));
    await Promise.all([postgresToStop?.stop(), redisToStop?.stop()]);
  });

  it('never has two shops waiting for the same amount, even when they order together', async () => {
    const placed = await Promise.all(
      Array.from({ length: 24 }, (_, i) =>
        order(i % 2 === 0 ? bookshop : cafe, `TOGETHER-${i}`, 500_000),
      ),
    );
    expect(placed.map((o) => o.status)).toEqual(placed.map(() => 201));
    expect(new Set(placed.map((o) => o.json.total_amount_rial)).size).toBe(placed.length);
  });

  it('credits a deposit to the shop it was made for and tells only that shop', async () => {
    const [forBooks, forCafe] = await Promise.all([
      order(bookshop, 'BOOK-1', 700_000),
      order(cafe, 'CAFE-1', 700_000),
    ]);

    const result = await deposit(forCafe.json.total_amount_rial);

    expect(result).toMatchObject({ match: true, order_id: forCafe.json.order_id });
    expect(await statusOf(forCafe.json.order_id)).toBe('paid');
    expect(await statusOf(forBooks.json.order_id)).toBe('pending');
    expect((await waitForWebhook('CAFE-1')).shop).toBe('cafe');
    expect(webhooks.filter((hook) => hook.ref === 'BOOK-1')).toEqual([]);
    const [message] = await drizzle.db
      .select()
      .from(inboundMessages)
      .where(eq(inboundMessages.id, result.inbound_id));
    expect(message?.merchantId).toBe(cafe.id);
  });

  it('takes money back from the shop that was paid when the bank reverses it', async () => {
    const { json: paid } = await order(cafe, 'CAFE-BACK', 810_000);
    await deposit(paid.total_amount_rial);
    expect(await statusOf(paid.order_id)).toBe('paid');

    await report(`بانک ملی ایران\nبرگشت از کارت *2222\nمبلغ: ${paid.total_amount_rial} ریال`);

    expect(await statusOf(paid.order_id)).toBe('reversed');
  });

  it('lets the owner settle an unmatched deposit for the other shop', async () => {
    const { json: open } = await order(cafe, 'CAFE-MANUAL', 930_000);
    const wrongAmount = await deposit(930_000 + 3);
    expect(wrongAmount.match).toBe(false);

    const confirmed = await call('POST', `/v1/admin/unmatched/${wrongAmount.inbound_id}/confirm`, {
      order_id: open.order_id,
    });

    expect(confirmed.status).toBeLessThan(300);
    expect(await statusOf(open.order_id)).toBe('paid');
    expect((await waitForWebhook('CAFE-MANUAL')).shop).toBe('cafe');
  });

  it('gives turns over every shared card, whichever shop orders', async () => {
    const second = await call<{ id: string }>('POST', `/v1/admin/merchants/${bookshop.id}/cards`, {
      bank_code: 'melli',
      card_number: '6037997511113333',
      sheba: '',
      account_number: '0101234567002',
      owner_name: 'صاحب فروشگاه‌ها',
    });
    const path = `/v1/admin/merchants/${bookshop.id}/cards/${second.json.id}`;
    await call('PUT', `${path}/shares`, { merchant_ids: [cafe.id] });

    const used: string[] = [];
    for (let i = 0; i < 6; i++) {
      const placed = await order(i % 2 === 0 ? bookshop : cafe, `TURN-${i}`, 1_200_000);
      const [row] = await drizzle.db.select().from(orders).where(eq(orders.id, placed.json.order_id));
      used.push(row?.cardId ?? '');
    }
    await call('DELETE', path);

    expect(used.slice(0, 2).sort()).toEqual([cardId, second.json.id].sort());
    expect(used).toEqual([0, 1, 0, 1, 0, 1].map((turn) => used[turn]));
  });

  it('stops new orders once sharing ends but still confirms the open one', async () => {
    const { json: open } = await order(cafe, 'CAFE-LAST', 1_500_000);

    expect((await share([])).json.shared_with).toEqual([]);

    expect((await order(cafe, 'CAFE-REFUSED', 1_500_000)).status).toBeGreaterThanOrEqual(400);
    expect((await order(cafe, 'CAFE-REFUSED-2', 1_500_000, cardId)).status).toBeGreaterThanOrEqual(400);
    expect(await deposit(open.total_amount_rial)).toMatchObject({ order_id: open.order_id });
  });

  it('stops using a shared card while the shop that owns it is suspended', async () => {
    const owner = `/v1/admin/merchants/${bookshop.id}`;
    await call('POST', `${owner}/suspend`);
    const refused = await order(cafe, 'CAFE-SUSPENDED', 1_700_000);
    await call('POST', `${owner}/activate`);

    expect(refused.status).toBeGreaterThanOrEqual(400);
    expect((await order(cafe, 'CAFE-RESUMED', 1_700_000)).status).toBe(201);
  });

  it('shows a shared card in the other shop without letting that shop change it', async () => {
    const list = await call<{ items: Array<{ id: string; is_shared_in: boolean }> }>(
      'GET',
      `/v1/admin/merchants/${cafe.id}/cards`,
    );
    expect(list.json.items).toMatchObject([
      { id: cardId, is_shared_in: true, account_number: null },
    ]);
    const path = `/v1/admin/merchants/${cafe.id}/cards/${cardId}`;
    expect((await call('PATCH', path, { status: 'inactive' })).status).toBe(404);
    expect((await call('DELETE', path)).status).toBe(404);
    expect((await call('PUT', `${path}/shares`, { merchant_ids: [] })).status).toBe(404);
  });

  it('refuses to share with a shop the owner does not manage or to register the account twice', async () => {
    expect((await share([crypto.randomUUID()])).status).toBe(403);

    const twice = await call<{ code: string }>('POST', `/v1/admin/merchants/${cafe.id}/cards`, {
      bank_code: 'melli',
      card_number: '6037997511114444',
      sheba: '',
      account_number: '101234567001',
      owner_name: 'صاحب فروشگاه‌ها',
    });

    expect(twice.status).toBe(409);
    expect(twice.json.code).toBe(ERROR_CODES.ACCOUNT_IN_OTHER_SHOP);
    const rows = await drizzle.db.select().from(cards).where(eq(cards.merchantId, cafe.id));
    expect(rows).toEqual([]);
  });

  describe('sales reports', () => {
    const connect = (code: string) =>
      call<{ token: string; merchant_id: string; merchant_name: string }>(
        'POST',
        '/v1/app/reports/connect',
        { code },
        '',
      );
    const readSales = (token: string, query = '') =>
      call<SalesReport>('GET', `/v1/app/reports/sales${query}`, undefined, token);

    async function grant(shop: Shop) {
      const path = `/v1/admin/merchants/${shop.id}/report-viewers`;
      const created = await call<{ id: string; access_code: string }>('POST', path, {
        label: 'حسابدار',
      });
      expect(created.status).toBe(201);
      return { id: created.json.id, code: created.json.access_code, path };
    }

    async function soldBy(shop: Shop) {
      const rows = await drizzle.db.select().from(orders).where(eq(orders.merchantId, shop.id));
      const paid = rows.filter((row) => row.status === 'paid');
      return {
        paid_count: paid.length,
        gross_rial: paid.reduce((total, row) => total + Number(row.totalAmountRial), 0),
        reversed_count: rows.filter((row) => row.status === 'reversed').length,
      };
    }

    it('gives each phone the sales of its own shop only', async () => {
      const { json: sale } = await order(bookshop, 'BOOK-SOLD', 640_000);
      await deposit(sale.total_amount_rial);

      for (const shop of [bookshop, cafe]) {
        const access = await connect((await grant(shop)).code);
        expect(access.json).toMatchObject({ merchant_id: shop.id, merchant_name: shop.name });

        const other = shop === bookshop ? cafe : bookshop;
        const report = await readSales(access.json.token, `?days=7&merchant_id=${other.id}`);

        expect(report.status).toBe(200);
        expect(report.json.shop).toMatchObject({ merchant_id: shop.id, ...(await soldBy(shop)) });
        const refs = report.json.recent_sales.map((row) => row.order_ref);
        const prefix = shop === bookshop ? 'BOOK' : 'CAFE';
        expect(refs.length).toBeGreaterThan(0);
        expect(refs.every((ref) => ref.startsWith(prefix))).toBe(true);
      }
    });

    it('compares all shops for the owner and matches each shop on its own', async () => {
      const { json } = await call<{
        shops: Array<{ merchant_id: string; gross_rial: number; by_day: Array<{ gross_rial: number }> }>;
        totals: { gross_rial: number };
      }>('GET', '/v1/admin/sales?days=7');

      for (const shop of [bookshop, cafe]) {
        const row = json.shops.find((item) => item.merchant_id === shop.id);
        expect(row?.gross_rial).toBe((await soldBy(shop)).gross_rial);
        expect(row?.by_day).toHaveLength(7);
        expect(row?.by_day.at(-1)?.gross_rial).toBe(row?.gross_rial);
      }
      expect(json.totals.gross_rial).toBe(
        json.shops.reduce((total, shop) => total + shop.gross_rial, 0),
      );
    });

    it('accepts a code once, before it expires, and never after access is removed', async () => {
      const first = await grant(cafe);
      const access = await connect(first.code);
      expect((await connect(first.code)).status).toBe(401);

      const late = await grant(cafe);
      await drizzle.db
        .update(reportViewers)
        .set({ codeExpiresAt: new Date(Date.now() - 1000) })
        .where(inArray(reportViewers.id, [late.id]));
      expect((await connect(late.code)).status).toBe(401);

      expect((await readSales(access.json.token)).status).toBe(200);
      expect((await call('DELETE', `${first.path}/${first.id}`)).status).toBe(200);
      expect((await readSales(access.json.token)).status).toBe(401);
    });

    it('opens nothing else with a report token and nothing without one', async () => {
      const { token } = (await connect((await grant(cafe)).code)).json;
      expect((await call('GET', '/v1/admin/sales', undefined, token)).status).toBe(401);
      expect((await call('GET', '/v1/merchant/sales', undefined, token)).status).toBe(401);
      expect((await readSales('')).status).toBe(401);
      expect((await readSales(ownerToken)).status).toBe(401);
    });

    it('locks out an address that keeps guessing codes', async () => {
      const statuses: number[] = [];
      for (let i = 0; i < 8; i++) statuses.push((await connect(String(10_000_000 + i))).status);
      expect(statuses[0]).toBe(401);
      expect(statuses.at(-1)).toBe(429);
    });
  });
});
