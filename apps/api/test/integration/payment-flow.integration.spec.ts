import crypto from 'node:crypto';
import http from 'node:http';
import type { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { RedisContainer, type StartedRedisContainer } from '@testcontainers/redis';
import {
  apiKeys,
  cards,
  devices,
  inboundMessages,
  merchants,
  orders,
  paymentLinks,
  webhookDeliveries,
} from '@resid/db';
import { runMigrations } from '@resid/db/migrate';
import { seedDatabase, type SeedOutput } from '@resid/db/seed';
import { ERROR_CODES, MAX_ORDER_AMOUNT_RIAL } from '@resid/shared';
import { hmacSha256Hex, sealSecret, timingSafeEqualHex } from '@resid/shared/server';
import cookieParser from 'cookie-parser';
import { and, count, eq, like, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../../src/app.module';
import { DrizzleService } from '../../src/common/db/drizzle.service';
import { RedisService } from '../../src/common/redis/redis.service';
import { ProblemDetailsFilter } from '../../src/common/filters/problem-details.filter';
import { LoggingInterceptor } from '../../src/common/interceptors/logging.interceptor';
import { BankPatternsService } from '../../src/modules/bank-patterns/bank-patterns.service';
import { generateTotpCode } from '../../src/modules/auth/totp.util';
import { OrderExpiryProcessor } from '../../src/worker/order-expiry.processor';

interface CapturedWebhook {
  headers: http.IncomingHttpHeaders;
  body: string;
}

describe('Workstream B — Hardened Payment Flow, Security Invariants & T1-T12 Integration', () => {
  let pgContainer: StartedPostgreSqlContainer;
  let redisContainer: StartedRedisContainer;
  let webhookServer: http.Server;
  let webhookPort: number;
  let app: INestApplication;
  let apiUrl: string;
  let seeded: SeedOutput;
  let adminPassword = '';
  let adminTotpSecret: string | null = null;
  let cachedAdminToken: string | null = null;
  let drizzle: DrizzleService;
  let expiryProcessor: OrderExpiryProcessor;
  let bankPatternsService: BankPatternsService;

  const encryptionKey = 'integration-test-encryption-key-32bytes';
  const webhookSecret = 'rwh_integration_secret_12345';

  let webhookFailRemaining = 0;
  const receivedWebhooks: CapturedWebhook[] = [];

  function signMerchant(rawBody: string, ts: string, secret = seeded.apiKeySecret): string {
    return hmacSha256Hex(`${rawBody}${ts}`, secret);
  }

  function signDevice(
    rawBody: string,
    ts: string,
    nonce: string,
    secret = seeded.deviceSecret,
  ): string {
    return hmacSha256Hex(`${ts}${nonce}${rawBody}`, secret);
  }

  async function merchantPost(
    path: string,
    payload: unknown,
    opts?: {
      apiId?: string;
      secret?: string;
      ts?: string;
      sig?: string;
    },
  ) {
    const body = JSON.stringify(payload);
    const ts = opts?.ts ?? String(Math.floor(Date.now() / 1000));
    const sig = opts?.sig ?? signMerchant(body, ts, opts?.secret);
    return fetch(`${apiUrl}${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Api-Id': opts?.apiId ?? seeded.apiKeyId,
        'X-Timestamp': ts,
        'X-Signature': sig,
      },
      body,
    });
  }

  async function merchantGet(
    path: string,
    opts?: { apiId?: string; secret?: string; ts?: string },
  ) {
    const ts = opts?.ts ?? String(Math.floor(Date.now() / 1000));
    const sig = signMerchant('', ts, opts?.secret);
    return fetch(`${apiUrl}${path}`, {
      method: 'GET',
      headers: {
        'X-Api-Id': opts?.apiId ?? seeded.apiKeyId,
        'X-Timestamp': ts,
        'X-Signature': sig,
      },
    });
  }

  async function deviceIngest(
    payload: {
      source: 'sms' | 'notification';
      sender: string;
      package_name: string | null;
      body: string;
      bank_ts: string;
    },
    opts?: {
      deviceId?: string;
      secret?: string;
      ts?: string;
      nonce?: string;
      sig?: string;
    },
  ) {
    const body = JSON.stringify(payload);
    const ts = opts?.ts ?? String(Math.floor(Date.now() / 1000));
    const nonce = opts?.nonce ?? crypto.randomUUID();
    const sig = opts?.sig ?? signDevice(body, ts, nonce, opts?.secret);
    return fetch(`${apiUrl}/v1/ingest`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Device-Id': opts?.deviceId ?? seeded.deviceId,
        'X-Timestamp': ts,
        'X-Nonce': nonce,
        'X-Signature': sig,
      },
      body,
    });
  }

  async function adminPost(path: string, payload: unknown) {
    const token = await adminLogin();
    return fetch(`${apiUrl}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    });
  }

  async function reserve(merchantOrderRef: string, baseAmountRial: number) {
    const res = await merchantPost('/v1/orders', {
      merchant_order_ref: merchantOrderRef,
      base_amount_rial: baseAmountRial,
    });
    expect(res.status).toBe(201);
    return (await res.json()) as { order_id: string; total_amount_rial: number; code: number };
  }

  async function orderRow(orderId: string) {
    const [row] = await drizzle.db.select().from(orders).where(eq(orders.id, orderId));
    if (!row) throw new Error(`order ${orderId} not found`);
    return row;
  }

  /** Delivers a Bank Melli deposit; overrides change the channel, sender, text or bank clock. */
  async function reportDeposit(
    amountRial: number,
    overrides: Partial<Parameters<typeof deviceIngest>[0]> = {},
  ) {
    const res = await deviceIngest({
      source: 'sms',
      sender: 'BankMelli',
      package_name: null,
      body: `بانک ملی ایران\nانتقال به کارت *1234\nمبلغ: ${amountRial} ریال`,
      bank_ts: new Date().toISOString(),
      ...overrides,
    });
    expect(res.status).toBe(200);
    return (await res.json()) as {
      match: boolean;
      match_status: string;
      order_id: string | null;
      failure_reason: string | null;
      inbound_id: string;
    };
  }

  async function adminLogin(): Promise<string> {
    if (cachedAdminToken) {
      return cachedAdminToken;
    }
    const res = await fetch(`${apiUrl}/v1/admin/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: seeded.adminEmail,
        password: adminPassword,
        ...(adminTotpSecret ? { totp_code: generateTotpCode(adminTotpSecret) } : {}),
      }),
    });
    expect(res.status).toBe(200);
    const json = (await res.json()) as { access_token: string };
    cachedAdminToken = json.access_token;
    return cachedAdminToken;
  }

  beforeAll(async () => {
    webhookServer = http.createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on('data', (chunk: Buffer) => chunks.push(chunk));
      req.on('end', () => {
        const bodyStr = Buffer.concat(chunks).toString('utf8');
        if (webhookFailRemaining > 0) {
          webhookFailRemaining--;
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end('{"error":"simulated_500"}');
          return;
        }
        receivedWebhooks.push({
          headers: req.headers,
          body: bodyStr,
        });
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end('{"ok":true}');
      });
    });

    await new Promise<void>((resolve) => {
      webhookServer.listen(0, '127.0.0.1', () => {
        const addr = webhookServer.address();
        webhookPort = typeof addr === 'object' && addr ? addr.port : 0;
        resolve();
      });
    });

    [pgContainer, redisContainer] = await Promise.all([
      new PostgreSqlContainer('postgres:16-alpine').start(),
      new RedisContainer('redis:7-alpine').start(),
    ]);

    const dbUrl = pgContainer.getConnectionUri();
    const redisUrl = `redis://${redisContainer.getHost()}:${redisContainer.getMappedPort(6379)}`;

    process.env.DATABASE_URL = dbUrl;
    process.env.REDIS_URL = redisUrl;
    process.env.APP_ENCRYPTION_KEY = encryptionKey;
    process.env.RUN_WORKERS = 'true';
    process.env.LOG_LEVEL = 'silent';
    process.env.WEBHOOK_BACKOFF_MS = '100';
    process.env.SEED_WEBHOOK_URL = `http://127.0.0.1:${webhookPort}/webhook`;
    process.env.SEED_WEBHOOK_SECRET = webhookSecret;

    await runMigrations(dbUrl);
    seeded = await seedDatabase(dbUrl, encryptionKey);
    adminPassword = seeded.adminPassword;

    app = await NestFactory.create(AppModule, {
      rawBody: true,
      logger: ['error', 'warn'],
      abortOnError: false,
    });
    app.use(cookieParser());
    app.useGlobalFilters(new ProblemDetailsFilter());
    app.useGlobalInterceptors(app.get(LoggingInterceptor));
    await app.listen(0, '127.0.0.1');

    drizzle = app.get(DrizzleService);
    expiryProcessor = app.get(OrderExpiryProcessor);
    bankPatternsService = app.get(BankPatternsService);

    const server = app.getHttpServer() as http.Server;
    const address = server.address() as { port: number };
    apiUrl = `http://127.0.0.1:${address.port}`;
  });

  afterAll(async () => {
    const appToClose = app as INestApplication | undefined;
    const webhookServerToClose = webhookServer as http.Server | undefined;
    const pgToStop = pgContainer as StartedPostgreSqlContainer | undefined;
    const redisToStop = redisContainer as StartedRedisContainer | undefined;
    if (appToClose) await appToClose.close();
    if (webhookServerToClose) await new Promise<void>((resolve) => webhookServerToClose.close(() => resolve()));
    await Promise.all([pgToStop?.stop(), redisToStop?.stop()]);
  });

  it('Phase3-B3: enforces password change + TOTP QR enrollment on fresh seeded admin', async () => {
    const firstLogin = await fetch(`${apiUrl}/v1/admin/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: seeded.adminEmail, password: seeded.adminPassword }),
    });
    expect(firstLogin.status).toBe(200);
    const loginBody = (await firstLogin.json()) as {
      access_token: string;
      requires_security_setup: boolean;
      user: { must_change_password: boolean; totp_required: boolean; totp_enabled: boolean };
    };
    expect(loginBody.requires_security_setup).toBe(true);
    expect(loginBody.user.must_change_password).toBe(true);
    expect(loginBody.user.totp_required).toBe(true);

    const blockedOrders1 = await fetch(`${apiUrl}/v1/admin/orders`, {
      headers: { Authorization: `Bearer ${loginBody.access_token}` },
    });
    expect(blockedOrders1.status).toBe(403);
    expect(((await blockedOrders1.json()) as { code: string }).code).toBe(
      ERROR_CODES.PASSWORD_CHANGE_REQUIRED,
    );

    const nextPassword = 'ResidUpdatedAdminPass!2026';
    const pwRes = await fetch(`${apiUrl}/v1/admin/auth/change-password`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${loginBody.access_token}`,
      },
      body: JSON.stringify({
        current_password: seeded.adminPassword,
        new_password: nextPassword,
      }),
    });
    expect(pwRes.status).toBe(200);
    adminPassword = nextPassword;

    const blockedOrders2 = await fetch(`${apiUrl}/v1/admin/orders`, {
      headers: { Authorization: `Bearer ${loginBody.access_token}` },
    });
    expect(blockedOrders2.status).toBe(403);
    expect(((await blockedOrders2.json()) as { code: string }).code).toBe(
      ERROR_CODES.TOTP_ENROLLMENT_REQUIRED,
    );

    const totpSetupRes = await fetch(`${apiUrl}/v1/admin/auth/totp/setup`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${loginBody.access_token}` },
    });
    expect(totpSetupRes.status).toBe(201);
    const totpSetup = (await totpSetupRes.json()) as {
      secret: string;
      otpauth_url: string;
      qr_data_url: string;
    };
    expect(totpSetup.secret.length).toBeGreaterThan(10);
    expect(totpSetup.qr_data_url.startsWith('data:image/png;base64,')).toBe(true);

    const totpVerifyRes = await fetch(`${apiUrl}/v1/admin/auth/totp/verify`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${loginBody.access_token}`,
      },
      body: JSON.stringify({ code: generateTotpCode(totpSetup.secret) }),
    });
    expect(totpVerifyRes.status).toBe(201);
    adminTotpSecret = totpSetup.secret;

    const loginMissingTotp = await fetch(`${apiUrl}/v1/admin/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: seeded.adminEmail, password: adminPassword }),
    });
    expect(loginMissingTotp.status).toBe(401);

    const unlockedToken = await adminLogin();
    const okOrders = await fetch(`${apiUrl}/v1/admin/orders`, {
      headers: { Authorization: `Bearer ${unlockedToken}` },
    });
    expect(okOrders.status).toBe(200);
  });

  it('T4: reserves order, matches Bank Melli SMS in window, and delivers HMAC(body+ts) webhook', async () => {
    const startCount = receivedWebhooks.length;
    const orderRes = await merchantPost('/v1/orders', {
      merchant_order_ref: 'T4-ORDER-1',
      base_amount_rial: 20000,
    });
    expect(orderRes.status).toBe(201);
    const order = (await orderRes.json()) as {
      order_id: string;
      total_amount_rial: number;
      code: number;
    };
    expect(order.total_amount_rial).toBe(20000 + order.code);

    const ingestRes = await deviceIngest({
      source: 'sms',
      sender: 'BankMelli',
      package_name: null,
      body: `بانک ملی ایران\nانتقال به کارت *1234\nمبلغ: ${order.total_amount_rial} ریال\nپیگیری: 99123`,
      bank_ts: new Date().toISOString(),
    });
    expect(ingestRes.status).toBe(200);
    const ingestJson = (await ingestRes.json()) as {
      accepted: boolean;
      dedupe: boolean;
      match: boolean;
      order_id: string | null;
    };
    expect(ingestJson).toMatchObject({
      accepted: true,
      dedupe: false,
      match: true,
      order_id: order.order_id,
    });

    const deadline = Date.now() + 10_000;
    while (receivedWebhooks.length <= startCount && Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 100));
    }
    expect(receivedWebhooks.length).toBeGreaterThan(startCount);

    const delivered = receivedWebhooks[receivedWebhooks.length - 1];
    expect(delivered).toBeDefined();
    if (!delivered) return;

    const whTs = String(delivered.headers['x-resid-timestamp']);
    const whSig = String(delivered.headers['x-resid-signature']);
    const expectedSig = `sha256=${hmacSha256Hex(`${delivered.body}${whTs}`, webhookSecret)}`;
    expect(timingSafeEqualHex(whSig, expectedSig)).toBe(true);

    const detailRes = await merchantGet(`/v1/orders/${order.order_id}`);
    expect(detailRes.status).toBe(200);
    const detail = (await detailRes.json()) as { order: { status: string } };
    expect(detail.order.status).toBe('paid');
  });

  it('T1: two concurrent reserves with same base produce distinct totals without leaked 23505 error', async () => {
    const [r1, r2] = await Promise.all([
      merchantPost('/v1/orders', { merchant_order_ref: 'T1-A', base_amount_rial: 30000 }),
      merchantPost('/v1/orders', { merchant_order_ref: 'T1-B', base_amount_rial: 30000 }),
    ]);
    expect(r1.status).toBe(201);
    expect(r2.status).toBe(201);
    const j1 = (await r1.json()) as { total_amount_rial: number };
    const j2 = (await r2.json()) as { total_amount_rial: number };
    expect(j1.total_amount_rial).not.toBe(j2.total_amount_rial);
  });

  /** Keeps every Toman-aligned code of a small order busy from `firstStep` (in Tomans) up. */
  async function holdCodes(
    baseRial: number,
    firstStep: number,
    cardId = seeded.cardId,
  ): Promise<() => Promise<void>> {
    const refPrefix = `HELD-${cardId}-${baseRial}-`;
    const past = new Date(Date.now() - 60_000);
    const rows = Array.from({ length: 999 - firstStep + 1 }, (_, idx) => {
      const code = (firstStep + idx) * 10;
      return {
        merchantId: seeded.merchantId,
        cardId,
        merchantOrderRef: `${refPrefix}${code}`,
        baseAmountRial: BigInt(baseRial),
        code,
        totalAmountRial: BigInt(baseRial + code),
        status: 'cooling' as const,
        reservedAt: past,
        expiresAt: past,
        cooldownUntil: new Date(Date.now() + 30 * 60_000),
        metadata: {},
      };
    });
    await drizzle.db.insert(orders).values(rows).onConflictDoNothing();
    return async () => {
      await drizzle.db.delete(orders).where(like(orders.merchantOrderRef, `${refPrefix}%`));
    };
  }

  it('T2 & T10: exhausted/cooling open-amount range triggers AMOUNT_RANGE_EXHAUSTED problem+json without leaking 23505', async () => {
    const releaseCodes = await holdCodes(1000, 1);

    const res = await merchantPost('/v1/orders', {
      merchant_order_ref: 'T2-EXHAUSTED-REQ',
      base_amount_rial: 1000,
    });
    expect(res.status).toBe(409);
    expect(res.headers.get('content-type')).toContain('application/problem+json');
    const problem = (await res.json()) as { code: string; status: number };
    expect(problem.code).toBe(ERROR_CODES.AMOUNT_RANGE_EXHAUSTED);
    await releaseCodes();
  });

  it('T3: duplicate ingest sent twice returns dedupe=true and inserts exactly one inbound row', async () => {
    const orderRes = await merchantPost('/v1/orders', {
      merchant_order_ref: 'T3-ORDER',
      base_amount_rial: 40000,
    });
    const order = (await orderRes.json()) as { total_amount_rial: number };

    const payload = {
      source: 'sms' as const,
      sender: 'BankMelli',
      package_name: null,
      body: `بانک ملی ایران\nانتقال به کارت *1234\nمبلغ: ${order.total_amount_rial} ریال\nپیگیری: 333111`,
      bank_ts: new Date().toISOString(),
    };

    const first = await deviceIngest(payload, { nonce: 't3-nonce-1' });
    const second = await deviceIngest(payload, { nonce: 't3-nonce-2' });

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    const j1 = (await first.json()) as { dedupe: boolean; match: boolean; inbound_id: string };
    const j2 = (await second.json()) as { dedupe: boolean; match: boolean; inbound_id: string };
    expect(j1.dedupe).toBe(false);
    expect(j1.match).toBe(true);
    expect(j2.dedupe).toBe(true);
    expect(j2.inbound_id).toBe(j1.inbound_id);

    const rows = await drizzle.db
      .select({ total: count() })
      .from(inboundMessages)
      .where(eq(inboundMessages.id, j1.inbound_id));
    expect(rows[0]?.total).toBe(1);
  });

  it('T5 & T6 & B4: late payment stays unmatched, can be confirmed by hand when expired, never when cancelled', async () => {
    // T5: pending -> cooling
    const r5 = await merchantPost('/v1/orders', {
      merchant_order_ref: 'T5-COOLING',
      base_amount_rial: 50000,
    });
    const o5 = (await r5.json()) as { order_id: string; total_amount_rial: number };

    const past = new Date(Date.now() - 60_000);
    const futureCooldown = new Date(Date.now() + 20 * 60_000);
    await drizzle.db
      .update(orders)
      .set({ expiresAt: past, cooldownUntil: futureCooldown })
      .where(eq(orders.id, o5.order_id));

    await expiryProcessor.processExpiries(new Date());

    const coolingIngest = await deviceIngest({
      source: 'sms',
      sender: 'BankMelli',
      package_name: null,
      body: `بانک ملی ایران\nانتقال به کارت *1234\nمبلغ: ${o5.total_amount_rial} ریال`,
      bank_ts: new Date().toISOString(),
    });
    const coolingJson = (await coolingIngest.json()) as {
      match: boolean;
      match_status: string;
      inbound_id: string;
    };
    expect(coolingJson.match).toBe(false);
    expect(coolingJson.match_status).toBe('unmatched');

    // T6: cooling -> expired
    await drizzle.db
      .update(orders)
      .set({ cooldownUntil: past })
      .where(eq(orders.id, o5.order_id));
    await expiryProcessor.processExpiries(new Date());

    const expiredIngest = await deviceIngest({
      source: 'sms',
      sender: 'BankMelli',
      package_name: null,
      body: `بانک ملی ایران\nانتقال به کارت *1234\nمبلغ: ${o5.total_amount_rial} ریال\nپیگیری: 666`,
      bank_ts: new Date().toISOString(),
    });
    const expiredJson = (await expiredIngest.json()) as {
      match: boolean;
      match_status: string;
      inbound_id: string;
    };
    expect(expiredJson.match).toBe(false);
    expect(expiredJson.match_status).toBe('unmatched');

    expect(expiredJson).toMatchObject({ failure_reason: 'LATE_PAYMENT' });

    // B4: a cancelled order can never be confirmed; an expired one records money that did arrive
    const cancelled = await reserve('T5-CANCELLED', 51000);
    expect((await merchantPost(`/v1/orders/${cancelled.order_id}/cancel`, {})).status).toBe(200);
    const confirmCancelled = await adminPost(`/v1/admin/unmatched/${expiredJson.inbound_id}/confirm`, {
      order_id: cancelled.order_id,
    });
    expect(confirmCancelled.status).toBe(409);
    const problem = (await confirmCancelled.json()) as { code: string };
    expect(problem.code).toBe(ERROR_CODES.ORDER_NOT_PENDING);

    const confirmExpired = await adminPost(`/v1/admin/unmatched/${expiredJson.inbound_id}/confirm`, {
      order_id: o5.order_id,
    });
    expect(confirmExpired.status).toBe(200);
    expect((await orderRow(o5.order_id)).status).toBe('paid');

    const ignoreMatched = await adminPost(`/v1/admin/unmatched/${expiredJson.inbound_id}/ignore`, {});
    expect(ignoreMatched.status).toBe(409);
  });

  it('T7: customer paying rounded base amount instead of total becomes unmatched and appears in unmatched queue', async () => {
    const orderRes = await merchantPost('/v1/orders', {
      merchant_order_ref: 'T7-ROUNDED',
      base_amount_rial: 60000,
    });
    const order = (await orderRes.json()) as { order_id: string };

    const ingestRes = await deviceIngest({
      source: 'sms',
      sender: 'BankMelli',
      package_name: null,
      body: 'بانک ملی ایران\nانتقال به کارت *1234\nمبلغ: 60,000 ریال',
      bank_ts: new Date().toISOString(),
    });
    const ingestJson = (await ingestRes.json()) as {
      match: boolean;
      match_status: string;
      inbound_id: string;
    };
    expect(ingestJson.match).toBe(false);
    expect(ingestJson.match_status).toBe('unmatched');
    expect(ingestJson).toMatchObject({ failure_reason: 'ROUNDED_AMOUNT' });

    const token = await adminLogin();
    const queueRes = await fetch(`${apiUrl}/v1/admin/unmatched?page=1&limit=50`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const queueJson = (await queueRes.json()) as { items: Array<{ id: string }> };
    expect(queueJson.items.some((i) => i.id === ingestJson.inbound_id)).toBe(true);

    const detail = (await (await merchantGet(`/v1/orders/${order.order_id}`)).json()) as {
      order: { status: string };
    };
    expect(detail.order.status).toBe('pending');
  });

  it('T8: 20 parallel identical ingests for one order yield exactly one match, 19 dedupes, one paid order', async () => {
    const orderRes = await merchantPost('/v1/orders', {
      merchant_order_ref: 'T8-PARALLEL',
      base_amount_rial: 70000,
    });
    const order = (await orderRes.json()) as { order_id: string; total_amount_rial: number };

    const payload = {
      source: 'sms' as const,
      sender: 'BankMelli',
      package_name: null,
      body: `بانک ملی ایران\nانتقال به کارت *1234\nمبلغ: ${order.total_amount_rial} ریال\nپیگیری: 8888`,
      bank_ts: new Date().toISOString(),
    };

    const responses = await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        deviceIngest(payload, { nonce: `t8-nonce-${i}-${Date.now()}` }),
      ),
    );

    const jsons = await Promise.all(
      responses.map(async (r) => {
        expect(r.status).toBe(200);
        return (await r.json()) as { dedupe: boolean; match: boolean };
      }),
    );

    expect(jsons.filter((j) => !j.dedupe)).toHaveLength(1);
    expect(jsons.filter((j) => j.dedupe)).toHaveLength(19);
    expect(jsons.every((j) => j.match)).toBe(true);
  });

  it('T9 & B5: webhook receiver returning 500 retries with backoff until 200; replay re-signs with fresh timestamp', async () => {
    const drainDeadline = Date.now() + 8_000;
    while (Date.now() < drainDeadline) {
      const pendingRows = await drizzle.db
        .select({ id: webhookDeliveries.id })
        .from(webhookDeliveries)
        .where(eq(webhookDeliveries.status, 'pending'))
        .limit(1);
      if (pendingRows.length === 0) break;
      await new Promise((r) => setTimeout(r, 50));
    }
    await new Promise((r) => setTimeout(r, 80));

    webhookFailRemaining = 2;
    const beforeCount = receivedWebhooks.length;

    const orderRes = await merchantPost('/v1/orders', {
      merchant_order_ref: 'T9-RETRY',
      base_amount_rial: 80000,
    });
    const order = (await orderRes.json()) as { order_id: string; total_amount_rial: number };

    await deviceIngest({
      source: 'sms',
      sender: 'BankMelli',
      package_name: null,
      body: `بانک ملی ایران\nانتقال به کارت *1234\nمبلغ: ${order.total_amount_rial} ریال`,
      bank_ts: new Date().toISOString(),
    });

    const deadline = Date.now() + 10_000;
    while (receivedWebhooks.length <= beforeCount && Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 100));
    }
    expect(receivedWebhooks.length).toBeGreaterThan(beforeCount);

    // Wait briefly for DB update after 200 response
    await new Promise((r) => setTimeout(r, 150));
    const deliveries = await drizzle.db
      .select()
      .from(webhookDeliveries)
      .where(eq(webhookDeliveries.orderId, order.order_id));
    expect(deliveries).toHaveLength(1);
    const del = deliveries[0];
    expect(del).toBeDefined();
    if (!del) return;
    expect(del.status).toBe('sent');
    expect(del.attempts).toBe(3);

    // Manual replay re-signs and delivers again
    const replayCountBefore = receivedWebhooks.length;
    const token = await adminLogin();
    const replayRes = await fetch(`${apiUrl}/v1/admin/webhooks/${del.id}/replay`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(replayRes.status).toBe(200);

    const replayDeadline = Date.now() + 5_000;
    while (receivedWebhooks.length <= replayCountBefore && Date.now() < replayDeadline) {
      await new Promise((r) => setTimeout(r, 100));
    }
    expect(receivedWebhooks.length).toBeGreaterThan(replayCountBefore);
  });

  it('T11: source=notification behaves identically to sms', async () => {
    const orderRes = await merchantPost('/v1/orders', {
      merchant_order_ref: 'T11-NOTIF',
      base_amount_rial: 90000,
    });
    const order = (await orderRes.json()) as { order_id: string; total_amount_rial: number };

    const ingestRes = await deviceIngest({
      source: 'notification',
      sender: '0|com.pmb.mobile|1001|null|1000',
      package_name: 'com.pmb.mobile',
      body: `بانک ملی ایران\nواریز مبلغ: ${order.total_amount_rial} ریال\nکارت *1234`,
      bank_ts: new Date().toISOString(),
    });
    expect(ingestRes.status).toBe(200);
    const json = (await ingestRes.json()) as { match: boolean; order_id: string | null };
    expect(json.match).toBe(true);
    expect(json.order_id).toBe(order.order_id);
  });

  it('T12: Rial vs Toman SMS ambiguity normalizes both to integer Rial', async () => {
    const rToman = await merchantPost('/v1/orders', {
      merchant_order_ref: 'T12-TOMAN',
      base_amount_rial: 110000,
    });
    const oToman = (await rToman.json()) as { order_id: string; total_amount_rial: number };
    // Ensure divisible by 10 for clean Toman test by seeding a custom pattern or creating exact match
    // If oToman.total_amount_rial is not a multiple of 10, test parser via Toman pattern with exact Rial order
    const tomanOrderTotal = oToman.total_amount_rial;

    // Update/insert a high-priority test pattern specifically containing "تومان" and one with "ریال"
    const token = await adminLogin();
    const createPatRes = await fetch(`${apiUrl}/v1/admin/bank-patterns`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        bank_code: 'melli',
        priority: 1,
        regex: 'تست‌تومان\\s+واریز\\s+([\\d۰-۹,٬]+)\\s*(تومان)',
        fields: {
          amountGroup: 1,
          unitGroup: 2,
          amountUnit: 'toman',
          creditKeywords: ['واریز'],
          debitKeywords: ['برداشت'],
        },
        active: true,
      }),
    });
    expect(createPatRes.status).toBe(201);
    await bankPatternsService.reloadCache();

    // Test Toman SMS against an exact multiple-of-10 order, or verify parsed JSON directly
    const ingestToman = await deviceIngest({
      source: 'sms',
      sender: 'BankMelli',
      package_name: null,
      body: `تست‌تومان واریز 12,345 تومان`,
      bank_ts: new Date().toISOString(),
    });
    expect(ingestToman.status).toBe(200);
    const tomanResJson = (await ingestToman.json()) as { inbound_id: string };
    const [inbRow] = await drizzle.db
      .select()
      .from(inboundMessages)
      .where(eq(inboundMessages.id, tomanResJson.inbound_id))
      .limit(1);
    expect(inbRow?.parsed?.amountUnit).toBe('toman');
    expect(inbRow?.parsed?.amountRial).toBe(123450);

    // And verify explicit ریال SMS matches pending order in Rial
    const ingestRial = await deviceIngest({
      source: 'sms',
      sender: 'BankMelli',
      package_name: null,
      body: `بانک ملی ایران\nانتقال به کارت *1234\nمبلغ: ${tomanOrderTotal} ریال`,
      bank_ts: new Date().toISOString(),
    });
    const rialJson = (await ingestRial.json()) as { match: boolean; order_id: string | null };
    expect(rialJson.match).toBe(true);
    expect(rialJson.order_id).toBe(oToman.order_id);
  });

  it('B6 Security Invariants: stale timestamp, replayed nonce, wrong sig (no DB insert), cross-merchant 404', async () => {
    const staleTs = String(Math.floor(Date.now() / 1000) - 350);

    // 1. Stale X-Timestamp (>300s) -> 401 on merchant & device
    const staleMerch = await merchantPost(
      '/v1/orders',
      { merchant_order_ref: 'SEC-STALE', base_amount_rial: 10000 },
      { ts: staleTs },
    );
    expect(staleMerch.status).toBe(401);

    const staleDev = await deviceIngest(
      {
        source: 'sms',
        sender: 'BankMelli',
        package_name: null,
        body: 'بانک ملی مبلغ 10000 ریال',
        bank_ts: new Date().toISOString(),
      },
      { ts: staleTs },
    );
    expect(staleDev.status).toBe(401);

    // 2. Replayed nonce -> 401
    const replayNonce = `sec-replay-${Date.now()}`;
    const firstDev = await deviceIngest(
      {
        source: 'sms',
        sender: 'BankMelli',
        package_name: null,
        body: 'پیام تست',
        bank_ts: new Date().toISOString(),
      },
      { nonce: replayNonce },
    );
    expect(firstDev.status).toBe(200);

    const secondDev = await deviceIngest(
      {
        source: 'sms',
        sender: 'BankMelli',
        package_name: null,
        body: 'پیام تست ۲',
        bank_ts: new Date().toISOString(),
      },
      { nonce: replayNonce },
    );
    expect(secondDev.status).toBe(401);

    // 3. Wrong signature -> 401 and NO DB row inserted
    const badRef = `SEC-BADSIG-${Date.now()}`;
    const badMerch = await merchantPost(
      '/v1/orders',
      { merchant_order_ref: badRef, base_amount_rial: 10000 },
      { sig: '0'.repeat(64) },
    );
    expect(badMerch.status).toBe(401);
    const leakedOrders = await drizzle.db
      .select()
      .from(orders)
      .where(and(eq(orders.merchantId, seeded.merchantId), eq(orders.merchantOrderRef, badRef)));
    expect(leakedOrders).toHaveLength(0);

    const badBody = `SEC-BADSIG-BODY-${Date.now()}`;
    const badDev = await deviceIngest(
      {
        source: 'sms',
        sender: 'BankMelli',
        package_name: null,
        body: badBody,
        bank_ts: new Date().toISOString(),
      },
      { sig: 'f'.repeat(64) },
    );
    expect(badDev.status).toBe(401);
    const leakedInbounds = await drizzle.db
      .select()
      .from(inboundMessages)
      .where(eq(inboundMessages.body, badBody));
    expect(leakedInbounds).toHaveLength(0);

    // 4. Cross-merchant access -> 404 (not 403, zero leakage)
    const [otherMerchant] = await drizzle.db
      .insert(merchants)
      .values({
        name: 'Other Merchant',
        slug: `other-merchant-${Date.now()}`,
        status: 'active',
        settings: {},
      })
      .returning();
    expect(otherMerchant).toBeDefined();
    if (!otherMerchant) return;

    const otherKeyId = `rk_other_${Date.now()}`;
    const otherKeySecret = `rsk_other_${Date.now()}`;
    await drizzle.db.insert(apiKeys).values({
      merchantId: otherMerchant.id,
      keyId: otherKeyId,
      keySecretHash: sealSecret(otherKeySecret, encryptionKey),
      scopes: ['orders:read', 'orders:write'],
    });
    const [otherCard] = await drizzle.db
      .insert(cards)
      .values({
        merchantId: otherMerchant.id,
        bankCode: 'melli',
        cardNumberMasked: '6037-99**-****-9999',
        sheba: 'IR060170000000100324200099',
        ownerName: 'Other Owner',
        status: 'active',
      })
      .returning();
    expect(otherCard).toBeDefined();
    if (!otherCard) return;

    const otherOrderRes = await merchantPost(
      '/v1/orders',
      { merchant_order_ref: 'OTHER-ORD-1', base_amount_rial: 25000, card_id: otherCard.id },
      { apiId: otherKeyId, secret: otherKeySecret },
    );
    expect(otherOrderRes.status).toBe(201);
    const otherOrder = (await otherOrderRes.json()) as { order_id: string };

    // Merchant A tries to read or cancel Merchant B's order -> 404 ORDER_NOT_FOUND
    const crossRead = await merchantGet(`/v1/orders/${otherOrder.order_id}`);
    expect(crossRead.status).toBe(404);
    const crossReadErr = (await crossRead.json()) as { code: string };
    expect(crossReadErr.code).toBe(ERROR_CODES.ORDER_NOT_FOUND);

    const crossCancel = await merchantPost(`/v1/orders/${otherOrder.order_id}/cancel`, {});
    expect(crossCancel.status).toBe(404);
  });

  it('Phase3-C4: disambiguates identical pending amounts across multiple cards using card_last4 and falls back to device card', async () => {
    const [secondCard] = await drizzle.db
      .insert(cards)
      .values({
        merchantId: seeded.merchantId,
        bankCode: 'melli',
        cardNumberMasked: '6037-99**-****-4455',
        sheba: 'IR060170000000100324200044',
        ownerName: 'Second Merchant Card',
        status: 'active',
      })
      .returning();
    expect(secondCard).toBeDefined();
    if (!secondCard) return;

    const r1 = await merchantPost('/v1/orders', {
      merchant_order_ref: 'C4-CARD1-SAME-TOTAL',
      base_amount_rial: 75000,
      card_id: seeded.cardId,
    });
    expect(r1.status).toBe(201);
    const o1 = (await r1.json()) as {
      order_id: string;
      code: number;
      total_amount_rial: number;
    };

    // Create a second active pending order on Card 2 with the IDENTICAL total_amount_rial
    // (valid under uniq_open_card_amount (card_id, total_amount_rial)).
    const now = new Date();
    const [o2Row] = await drizzle.db
      .insert(orders)
      .values({
        merchantId: seeded.merchantId,
        cardId: secondCard.id,
        merchantOrderRef: 'C4-CARD2-SAME-TOTAL',
        baseAmountRial: 75000n,
        code: o1.code,
        totalAmountRial: BigInt(o1.total_amount_rial),
        status: 'pending',
        reservedAt: now,
        expiresAt: new Date(now.getTime() + 15 * 60_000),
        cooldownUntil: new Date(now.getTime() + 45 * 60_000),
        metadata: {},
      })
      .returning();
    expect(o2Row).toBeDefined();
    if (!o2Row) return;

    // 1. Relay from device bound to Card 1 (*1234), but SMS explicitly states کارت *4455 -> must pay o2Row (Card 2)!
    const matchCard2Res = await deviceIngest({
      source: 'sms',
      sender: 'BankMelli',
      package_name: null,
      body: `بانک ملی ایران\nواریز به کارت *4455\nمبلغ: ${o1.total_amount_rial} ریال\nپیگیری: 881122`,
      bank_ts: new Date().toISOString(),
    });
    expect(matchCard2Res.status).toBe(200);
    expect(await matchCard2Res.json()).toMatchObject({
      accepted: true,
      match: true,
      order_id: o2Row.id,
    });

    const [o1StillPending] = await drizzle.db
      .select()
      .from(orders)
      .where(eq(orders.id, o1.order_id));
    expect(o1StillPending?.status).toBe('pending');

    // 2. Same amount without card digits -> falls back to device's bound card (o1 on Card 1)!
    const matchFallbackRes = await deviceIngest({
      source: 'sms',
      sender: 'BankMelli',
      package_name: null,
      body: `بانک ملی ایران\nواریز به حساب\nمبلغ: ${o1.total_amount_rial} ریال\nپیگیری: 881123`,
      bank_ts: new Date(Date.now() - 500).toISOString(),
    });
    expect(matchFallbackRes.status).toBe(200);
    expect(await matchFallbackRes.json()).toMatchObject({
      accepted: true,
      match: true,
      order_id: o1.order_id,
    });

    // 3. Money that names Card 2 never pays an order of Card 1, even when Card 2 has nothing open.
    const r3 = await merchantPost('/v1/orders', {
      merchant_order_ref: 'C4-CARD1-ONLY',
      base_amount_rial: 76000,
      card_id: seeded.cardId,
    });
    const o3 = (await r3.json()) as { order_id: string; total_amount_rial: number };
    const wrongCardRes = await deviceIngest({
      source: 'sms',
      sender: 'BankMelli',
      package_name: null,
      body: `بانک ملی ایران\nواریز به کارت *4455\nمبلغ: ${o3.total_amount_rial} ریال\nپیگیری: 881124`,
      bank_ts: new Date().toISOString(),
    });
    expect(await wrongCardRes.json()).toMatchObject({ match: false, match_status: 'unmatched' });
    const [o3Row] = await drizzle.db.select().from(orders).where(eq(orders.id, o3.order_id));
    expect(o3Row?.status).toBe('pending');
  });

  it('sends the SMS of a second bank on the same phone to the card of that bank', async () => {
    const [maskanCard] = await drizzle.db
      .insert(cards)
      .values({
        merchantId: seeded.merchantId,
        bankCode: 'maskan',
        cardNumberMasked: '6280-23**-****-7788',
        sheba: 'IR060170000000100324200055',
        ownerName: 'Maskan Card',
        status: 'active',
      })
      .returning();
    if (!maskanCard) throw new Error('card was not created');
    const reserved = await merchantPost('/v1/orders', {
      merchant_order_ref: 'TWO-BANKS-MELLI',
      base_amount_rial: 2_600_000,
      card_id: seeded.cardId,
    });
    const own = (await reserved.json()) as { order_id: string; code: number; total_amount_rial: number };
    const statusOf = async (id: string) =>
      (await drizzle.db.select().from(orders).where(eq(orders.id, id)))[0]?.status;
    const maskanSms = (line: string, balance: string) => ({
      source: 'sms' as const,
      sender: 'Bank Maskan',
      package_name: null,
      body: `${line}\nحساب:710000000022\nمانده:${balance}\n0930-14:51`,
      bank_ts: new Date().toISOString(),
    });
    const amount = own.total_amount_rial.toLocaleString('en-US');
    const deposit = `انتقال اينترنت:\u200E+${amount}\u200E`;

    // Only the other bank's order has this amount: Maskan money must not pay it.
    const early = await (await deviceIngest(maskanSms(deposit, '2,412,631'))).json();
    expect(early).toMatchObject({ match: false, match_status: 'unmatched' });
    expect(await statusOf(own.order_id)).toBe('pending');

    const now = new Date();
    const [maskanOrder] = await drizzle.db
      .insert(orders)
      .values({
        merchantId: seeded.merchantId,
        cardId: maskanCard.id,
        merchantOrderRef: 'TWO-BANKS-MASKAN',
        baseAmountRial: 2_600_000n,
        code: own.code,
        totalAmountRial: BigInt(own.total_amount_rial),
        status: 'pending',
        reservedAt: now,
        expiresAt: new Date(now.getTime() + 15 * 60_000),
        cooldownUntil: new Date(now.getTime() + 45 * 60_000),
        metadata: {},
      })
      .returning();
    if (!maskanOrder) throw new Error('order was not created');

    const debit = `خريد اينترنت:\u200E-${amount}\u200E`;
    const spent = await (await deviceIngest(maskanSms(debit, '405,471'))).json();
    expect(spent).toMatchObject({ match: false, match_status: 'invalid' });
    const paid = await (await deviceIngest(maskanSms(deposit, '9,412,631'))).json();
    expect(paid).toMatchObject({ match: true, order_id: maskanOrder.id });
    expect(await statusOf(own.order_id)).toBe('pending');

    // The same amount arriving at the phone's own bank still pays its own order.
    const ownDeposit = await deviceIngest({
      source: 'sms',
      sender: 'BankMelli',
      package_name: null,
      body: `بانک ملی ایران\nواریز به حساب\nمبلغ: ${amount} ریال\nمانده: 7,000,000 ریال`,
      bank_ts: new Date().toISOString(),
    });
    expect(await ownDeposit.json()).toMatchObject({ match: true, order_id: own.order_id });
    await drizzle.db.update(cards).set({ status: 'inactive' }).where(eq(cards.id, maskanCard.id));
  });

  it('separates several accounts of one bank by the account number in the SMS', async () => {
    const accounts = ['9800000015', '9800000023', '9800000031'];
    const inserted = await drizzle.db
      .insert(cards)
      .values(
        accounts.map((accountNumber, i) => ({
          merchantId: seeded.merchantId,
          bankCode: 'mellat',
          cardNumberMasked: `6104-33**-****-900${i}`,
          sheba: '',
          accountNumber,
          ownerName: `Mellat ${i}`,
          status: 'active' as const,
        })),
      )
      .returning();
    const cardOf = (accountNumber: string) =>
      inserted.find((card) => card.accountNumber === accountNumber)?.id ?? '';
    const now = new Date();
    const total = 3_400_120;
    const opened = await drizzle.db
      .insert(orders)
      .values(
        // The same amount is open on two accounts at once; only the account number tells them apart.
        ['9800000015', '9800000023'].map((accountNumber) => ({
          merchantId: seeded.merchantId,
          cardId: cardOf(accountNumber),
          merchantOrderRef: `ACCOUNT-${accountNumber}`,
          baseAmountRial: 3_400_000n,
          code: 120,
          totalAmountRial: BigInt(total),
          status: 'pending' as const,
          reservedAt: now,
          expiresAt: new Date(now.getTime() + 15 * 60_000),
          cooldownUntil: new Date(now.getTime() + 45 * 60_000),
          metadata: {},
        })),
      )
      .returning();
    const orderOf = (accountNumber: string) =>
      opened.find((order) => order.cardId === cardOf(accountNumber))?.id;
    const deposit = async (accountNumber: string, balance: string) =>
      (
        await deviceIngest({
          source: 'sms',
          sender: 'Bank Mellat',
          package_name: null,
          body: `حساب${accountNumber}\nواریز3,400,120\nمانده${balance}\n05/10/01-19:01`,
          bank_ts: new Date().toISOString(),
        })
      ).json();

    expect(await deposit('9800000031', '5,000,000')).toMatchObject({ match_status: 'unmatched' });
    expect(await deposit('9811111111', '6,000,000')).toMatchObject({
      match_status: 'unmatched',
      failure_reason: 'UNKNOWN_ACCOUNT',
    });
    expect(await deposit('9800000023', '7,000,000')).toMatchObject({
      match: true,
      order_id: orderOf('9800000023'),
    });
    // The same amount on the other account is a second payment, not a repeat of the first one.
    expect(await deposit('9800000015', '8,000,000')).toMatchObject({
      match: true,
      order_id: orderOf('9800000015'),
    });

    // The phone has relayed this bank's SMS, so new orders are spread over its cards too.
    const cardIds = [seeded.cardId, ...inserted.map((card) => card.id)];
    const ordersPerCard = async (refPrefix: string, baseRial: number, count: number) => {
      const responses = await Promise.all(
        Array.from({ length: count }, (_, i) =>
          merchantPost('/v1/orders', {
            merchant_order_ref: `${refPrefix}-${i}`,
            base_amount_rial: baseRial,
          }),
        ),
      );
      expect(responses.map((res) => res.status)).toEqual(Array(count).fill(201));
      const rows = await drizzle.db
        .select()
        .from(orders)
        .where(like(orders.merchantOrderRef, `${refPrefix}-%`));
      return cardIds.map((id) => rows.filter((row) => row.cardId === id).length);
    };

    // Even orders placed at the same moment take turns: every card gets exactly the same number.
    expect(await ordersPerCard('SPREAD-TURN', 4_000_000, 3 * cardIds.length)).toEqual(
      cardIds.map(() => 3),
    );

    // A full card is skipped instead of failing the order.
    const releaseFirst = await holdCodes(4_500_000, 1, cardIds[0]);
    const withFullCard = await ordersPerCard('SPREAD-FULL', 4_500_000, 2 * cardIds.length);
    expect(withFullCard[0]).toBe(0);
    expect(withFullCard.slice(1).every((count) => count >= 2)).toBe(true);

    // With every card full, an amount paid over 15 minutes ago is reused, a newer one is not.
    const releaseOthers = await Promise.all(cardIds.slice(1).map((id) => holdCodes(4_500_000, 1, id)));
    const markPaid = (code: number, minutesAgo: number) =>
      drizzle.db
        .update(orders)
        .set({ status: 'paid', paidAt: new Date(Date.now() - minutesAgo * 60_000) })
        .where(eq(orders.merchantOrderRef, `HELD-${cardIds[0]}-4500000-${code}`));
    await markPaid(500, 10);
    await markPaid(700, 20);
    const reuse = await merchantPost('/v1/orders', {
      merchant_order_ref: 'SPREAD-REUSE',
      base_amount_rial: 4_500_000,
    });
    expect(await reuse.json()).toMatchObject({ total_amount_rial: 4_500_700 });
    const exhausted = await merchantPost('/v1/orders', {
      merchant_order_ref: 'SPREAD-NONE',
      base_amount_rial: 4_500_000,
    });
    expect(exhausted.status).toBe(409);
    await Promise.all([releaseFirst(), ...releaseOthers.map((release) => release())]);
    await drizzle.db
      .update(orders)
      .set({ status: 'cancelled' })
      .where(like(orders.merchantOrderRef, 'SPREAD-%'));
    await drizzle.db
      .update(cards)
      .set({ status: 'inactive' })
      .where(and(eq(cards.merchantId, seeded.merchantId), eq(cards.bankCode, 'mellat')));
  });

  describe('wrong-order and missed-payment guards', () => {
    // These tests spend merchant API budget that the later load tests need in full.
    afterAll(async () => {
      const { client } = app.get(RedisService);
      const buckets = await client.keys('resid:rl:*');
      if (buckets.length > 0) await client.del(...buckets);
    });

    const bankApp = {
      source: 'notification' as const,
      sender: '0|com.pmb.mobile|1001|null|1000',
      package_name: 'com.pmb.mobile',
    };

    it('pays once when SMS and app notification report one deposit at the same moment', async () => {
      const order = await reserve('DUP-CONCURRENT', 120000);

      const results = await Promise.all([
        reportDeposit(order.total_amount_rial),
        reportDeposit(order.total_amount_rial, {
          ...bankApp,
          body: `بانک ملی ایران\nواریز مبلغ: ${order.total_amount_rial} ریال\nکارت *1234`,
        }),
      ]);

      expect(results.map((r) => r.match_status).sort()).toEqual(['ignored', 'matched']);
      expect(results.map((r) => r.order_id)).toEqual([order.order_id, order.order_id]);
      expect(results.find((r) => !r.match)?.failure_reason).toBe('DUPLICATE_NOTIFICATION');
    });

    it('does not hand out a just-paid total again', async () => {
      // Only the codes 10..40 are left, so reuse would be certain without the guard
      const releaseCodes = await holdCodes(2000, 5);
      const orderIds: string[] = [];
      for (let i = 0; i < 4; i++) {
        const order = await reserve(`REUSE-${i}`, 2000);
        orderIds.push(order.order_id);
        expect((await reportDeposit(order.total_amount_rial)).order_id).toBe(order.order_id);
      }

      const res = await merchantPost('/v1/orders', {
        merchant_order_ref: 'REUSE-AFTER',
        base_amount_rial: 2000,
      });
      expect(res.status).toBe(409);
      expect(((await res.json()) as { code: string }).code).toBe(ERROR_CODES.AMOUNT_RANGE_EXHAUSTED);
      expect(orderIds).toHaveLength(4);
      await releaseCodes();
    });

    it('does not hand out the total of a just-cancelled order, whose money may still arrive', async () => {
      const releaseCodes = await holdCodes(3000, 2);
      const order = await reserve('CANCEL-HELD', 3000);
      expect(order.total_amount_rial).toBe(3010);
      expect((await merchantPost(`/v1/orders/${order.order_id}/cancel`, {})).status).toBe(200);

      const res = await merchantPost('/v1/orders', {
        merchant_order_ref: 'AFTER-CANCEL',
        base_amount_rial: 3000,
      });
      expect(res.status).toBe(409);
      await releaseCodes();
    });

    it('confirms an on-time payment relayed after the order went cooling, including its link', async () => {
      const order = await reserve('LATE-RELAY', 130000);
      const row = await orderRow(order.order_id);
      if (!row.cardId) throw new Error('Expected a bank order');
      await drizzle.db.insert(paymentLinks).values({
        publicId: 'pl_late_relay',
        merchantId: row.merchantId,
        orderId: row.id,
        cardId: row.cardId,
        orderRef: row.merchantOrderRef,
        baseAmountRial: row.baseAmountRial,
        code: row.code,
        totalAmountRial: row.totalAmountRial,
        expiresAt: row.expiresAt,
      });
      await drizzle.db
        .update(orders)
        .set({
          reservedAt: new Date(Date.now() - 20 * 60_000),
          expiresAt: new Date(Date.now() - 5 * 60_000),
        })
        .where(eq(orders.id, order.order_id));
      await expiryProcessor.processExpiries(new Date());
      expect((await orderRow(order.order_id)).status).toBe('cooling');

      const result = await reportDeposit(order.total_amount_rial, {
        bank_ts: new Date(Date.now() - 10 * 60_000).toISOString(),
      });

      expect(result).toMatchObject({ match: true, order_id: order.order_id });
      expect((await orderRow(order.order_id)).status).toBe('paid');
      const [link] = await drizzle.db
        .select()
        .from(paymentLinks)
        .where(eq(paymentLinks.orderId, order.order_id));
      expect(link).toMatchObject({ status: 'paid', expiredAt: null });
    });

    it('matches a deposit stamped by an SMSC clock that runs ahead', async () => {
      const order = await reserve('FUTURE-CLOCK', 140000);

      const result = await reportDeposit(order.total_amount_rial, {
        bank_ts: new Date(Date.now() + 10 * 60_000).toISOString(),
      });

      expect(result).toMatchObject({ match: true, order_id: order.order_id });
    });

    it('leaves a deposit texted from a personal number unconfirmed', async () => {
      const order = await reserve('SPOOF', 150000);

      const result = await reportDeposit(order.total_amount_rial, { sender: '+989121234567' });

      expect(result).toMatchObject({ match: false, failure_reason: 'UNTRUSTED_SENDER' });
      expect((await orderRow(order.order_id)).status).toBe('pending');
    });

    it('auto-selects a card with a phone online over an emptier unwatched one', async () => {
      await drizzle.db
        .update(devices)
        .set({ lastHeartbeatAt: new Date() })
        .where(eq(devices.cardId, seeded.cardId));

      const order = await reserve('ONLINE-CARD', 160000);

      expect((await orderRow(order.order_id)).cardId).toBe(seeded.cardId);
    });
  });

  it('Phase3-A6 & Pairing: enforces 8-digit single-use hashed pairing and verified APK self-update flow', async () => {
    const token = await adminLogin();

    // 1. Create pairing -> 8-digit plaintext returned ONCE, hidden on list, single-use
    const createPairRes = await fetch(`${apiUrl}/v1/admin/merchants/${seeded.merchantId}/devices`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        card_id: seeded.cardId,
        label: 'Test Field Phone',
        sim_label: 'MCI-1',
      }),
    });
    expect(createPairRes.status).toBe(201);
    const createdDev = (await createPairRes.json()) as {
      id: string;
      pairing_code: string | null;
      has_active_pairing_code: boolean;
    };
    expect(createdDev.pairing_code).toMatch(/^\d{8}$/);
    expect(createdDev.has_active_pairing_code).toBe(true);

    const listDevsRes = await fetch(`${apiUrl}/v1/admin/devices`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(listDevsRes.status).toBe(200);
    const listBody = (await listDevsRes.json()) as {
      items: Array<{ id: string; pairing_code?: string | null; has_active_pairing_code: boolean }>;
    };
    const listedCreated = listBody.items.find((d) => d.id === createdDev.id);
    expect(listedCreated?.pairing_code).toBeUndefined();
    expect(listedCreated?.has_active_pairing_code).toBe(true);

    const pairOnceRes = await fetch(`${apiUrl}/v1/device/pair`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        pairing_code: createdDev.pairing_code,
        device_uuid: `field-phone-${Date.now()}`,
        version_code: 1,
        app_version: '1.0.0',
        model: 'Pixel 7',
        manufacturer: 'Google',
        android_version: '14',
      }),
    });
    expect(pairOnceRes.status).toBe(200);

    // Replay of same single-use code must fail
    const pairReplayRes = await fetch(`${apiUrl}/v1/device/pair`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        pairing_code: createdDev.pairing_code,
        device_uuid: `field-phone-replay-${Date.now()}`,
      }),
    });
    expect(pairReplayRes.status).toBe(401);

    // 2. Publish APK release & verify signed device discovery + tokenized binary download
    const dummyApk = Buffer.from('PK\x03\x04resid-integration-apk-payload-v2', 'utf8');
    const expectedSha = crypto.createHash('sha256').update(dummyApk).digest('hex');
    const fd = new FormData();
    fd.set('apk', new Blob([dummyApk], { type: 'application/vnd.android.package-archive' }), 'app-v2.apk');
    fd.set('version_code', '2');
    fd.set('version_name', '1.0.1');
    fd.set('min_supported_version_code', '1');
    fd.set('force', 'false');
    fd.set('notes', 'Release v2 test');

    const pubRes = await fetch(`${apiUrl}/v1/admin/app-releases`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: fd,
    });
    expect(pubRes.status).toBe(201);

    const ts = String(Math.floor(Date.now() / 1000));
    const nonce = crypto.randomUUID();
    const sig = signDevice('', ts, nonce);
    const latestRes = await fetch(`${apiUrl}/v1/app/latest`, {
      method: 'GET',
      headers: {
        'X-Device-Id': seeded.deviceId,
        'X-Timestamp': ts,
        'X-Nonce': nonce,
        'X-Signature': sig,
      },
    });
    expect(latestRes.status).toBe(200);
    const latestJson = (await latestRes.json()) as {
      version_code: number;
      sha256: string;
      apk_url: string;
    };
    expect(latestJson.version_code).toBe(2);
    expect(latestJson.sha256).toBe(expectedSha);

    const downloadRes = await fetch(latestJson.apk_url);
    expect(downloadRes.status).toBe(200);
    expect(downloadRes.headers.get('x-apk-sha256')).toBe(expectedSha);
    const downloadedBytes = Buffer.from(await downloadRes.arrayBuffer());
    expect(downloadedBytes.equals(dummyApk)).toBe(true);

    const tamperedUrl = latestJson.apk_url.replace(/token=[^&]+/, 'token=0.badtoken');
    const badDownloadRes = await fetch(tamperedUrl);
    expect(badDownloadRes.status).toBe(401);
  });

  it('B4 IDOR Sweep: blocks Merchant A admin across all 14 Merchant B admin endpoints (403/404)', async () => {
    const tokenA = await adminLogin();

    const [merchantB] = await drizzle.db
      .insert(merchants)
      .values({
        name: 'IDOR Merchant B',
        slug: `idor-b-${Date.now()}`,
        status: 'active',
        settings: {},
      })
      .returning();
    expect(merchantB).toBeDefined();
    if (!merchantB) return;

    const [cardB] = await drizzle.db
      .insert(cards)
      .values({
        merchantId: merchantB.id,
        bankCode: 'melli',
        cardNumberMasked: '6037-99**-****-8888',
        sheba: 'IR060170000000100324200088',
        ownerName: 'Owner B',
        status: 'active',
      })
      .returning();
    expect(cardB).toBeDefined();
    if (!cardB) return;

    const [deviceB] = await drizzle.db
      .insert(devices)
      .values({
        merchantId: merchantB.id,
        cardId: cardB.id,
        deviceUuid: `dev-b-${Date.now()}`,
        label: 'Phone B',
        status: 'active',
        devOverride: false,
      })
      .returning();
    expect(deviceB).toBeDefined();
    if (!deviceB) return;

    const now = new Date();
    const [orderB] = await drizzle.db
      .insert(orders)
      .values({
        merchantId: merchantB.id,
        cardId: cardB.id,
        merchantOrderRef: `IDOR-ORD-B-${Date.now()}`,
        baseAmountRial: 50000n,
        code: 17,
        totalAmountRial: 50017n,
        status: 'pending',
        reservedAt: now,
        expiresAt: new Date(now.getTime() + 1_800_000),
        cooldownUntil: new Date(now.getTime() + 5_400_000),
      })
      .returning();
    expect(orderB).toBeDefined();
    if (!orderB) return;

    const [inboundB] = await drizzle.db
      .insert(inboundMessages)
      .values({
        merchantId: merchantB.id,
        deviceId: deviceB.id,
        cardId: cardB.id,
        source: 'sms',
        dedupeHash: `hash-b-${Date.now()}`,
        sender: 'BankMelli',
        body: 'واریز ۵۰۰۰۰ ریال',
        bankTs: now,
        receivedAt: now,
        matchStatus: 'unmatched',
      })
      .returning();
    expect(inboundB).toBeDefined();
    if (!inboundB) return;

    const [deliveryB] = await drizzle.db
      .insert(webhookDeliveries)
      .values({
        merchantId: merchantB.id,
        orderId: orderB.id,
        event: 'order.paid',
        status: 'failed',
        payload: { event: 'order.paid', order_id: orderB.id },
      })
      .returning();
    expect(deliveryB).toBeDefined();
    if (!deliveryB) return;

    const endpoints: Array<{ method: string; path: string; body?: unknown }> = [
      { method: 'GET', path: `/v1/admin/orders?merchant_id=${merchantB.id}` },
      { method: 'GET', path: `/v1/admin/orders/summary?merchant_id=${merchantB.id}` },
      { method: 'GET', path: `/v1/admin/orders/${orderB.id}` },
      { method: 'POST', path: `/v1/admin/orders/${orderB.id}/cancel`, body: {} },
      { method: 'GET', path: `/v1/admin/merchants/${merchantB.id}/cards` },
      { method: 'GET', path: `/v1/admin/merchants/${merchantB.id}/devices` },
      { method: 'POST', path: `/v1/admin/devices/${deviceB.id}/re-pair`, body: {} },
      { method: 'GET', path: `/v1/admin/devices/${deviceB.id}/diagnostics` },
      { method: 'GET', path: `/v1/admin/webhooks?merchant_id=${merchantB.id}` },
      { method: 'POST', path: `/v1/admin/webhooks/${deliveryB.id}/replay`, body: {} },
      { method: 'GET', path: `/v1/admin/unmatched?merchant_id=${merchantB.id}` },
      {
        method: 'POST',
        path: `/v1/admin/unmatched/${inboundB.id}/confirm`,
        body: { order_id: orderB.id },
      },
      { method: 'GET', path: `/v1/admin/audit?merchant_id=${merchantB.id}` },
      { method: 'GET', path: `/v1/admin/merchants/${merchantB.id}/api-keys` },
    ];

    for (const ep of endpoints) {
      const res = await fetch(`${apiUrl}${ep.path}`, {
        method: ep.method,
        headers: {
          Authorization: `Bearer ${tokenA}`,
          ...(ep.body ? { 'Content-Type': 'application/json' } : {}),
        },
        ...(ep.body ? { body: JSON.stringify(ep.body) } : {}),
      });
      expect([403, 404], `${ep.method} ${ep.path} leaked HTTP ${res.status}`).toContain(res.status);
    }
  });

  it('D1 Parallel Reserve: 50 parallel orders with identical base amount return 50 unique totals', async () => {
    // Allow burst reserve + downstream D1/D2/D7 integration checks without tripping default 60/min merchant cap
    await drizzle.db
      .update(merchants)
      .set({ settings: { rateLimitPerMin: 500 } })
      .where(eq(merchants.id, seeded.merchantId));

    const base = 10_000_000;
    const prefix = `PAR50-${Date.now()}`;
    const responses = await Promise.all(
      Array.from({ length: 50 }, (_, idx) =>
        merchantPost('/v1/orders', {
          merchant_order_ref: `${prefix}-${idx}`,
          base_amount_rial: base,
          card_id: seeded.cardId,
        }),
      ),
    );

    const totals = new Set<number>();
    for (const res of responses) {
      expect(res.status).toBe(201);
      const data = (await res.json()) as { total_amount_rial: number };
      expect(data.total_amount_rial).toBeGreaterThan(base);
      totals.add(data.total_amount_rial);
    }
    expect(totals.size).toBe(50);
  });

  it('D1 Race Guard: simultaneous auto-match ingest vs manual confirm produces 1 winner and 1 webhook', async () => {
    const token = await adminLogin();
    const orderRes = await merchantPost('/v1/orders', {
      merchant_order_ref: `D1-RACE-${Date.now()}`,
      base_amount_rial: 1_500_000,
    });
    expect(orderRes.status).toBe(201);
    const order = (await orderRes.json()) as { order_id: string; total_amount_rial: number };

    const now = new Date();
    const [manualUnmatched] = await drizzle.db
      .insert(inboundMessages)
      .values({
        merchantId: seeded.merchantId,
        deviceId: seeded.deviceId,
        cardId: seeded.cardId,
        source: 'sms',
        dedupeHash: `race-manual-${Date.now()}`,
        sender: 'BankMelli',
        body: `بانک ملی واریز manual race ${order.total_amount_rial}`,
        bankTs: now,
        receivedAt: now,
        matchStatus: 'unmatched',
      })
      .returning();
    expect(manualUnmatched).toBeDefined();
    if (!manualUnmatched) return;

    const [ingestRes, confirmRes] = await Promise.all([
      deviceIngest({
        source: 'sms',
        sender: 'BankMelli',
        package_name: null,
        body: `بانک ملی ایران\nانتقال به کارت *1234\nمبلغ: ${order.total_amount_rial} ریال\nمانده: 5000000`,
        bank_ts: new Date().toISOString(),
      }),
      fetch(`${apiUrl}/v1/admin/unmatched/${manualUnmatched.id}/confirm`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ order_id: order.order_id }),
      }),
    ]);

    const ingestJson =
      ingestRes.status === 200
        ? ((await ingestRes.json()) as { match: boolean })
        : { match: false };
    const confirmWon = confirmRes.status === 200 || confirmRes.status === 201;
    const ingestWon = ingestRes.status === 200 && ingestJson.match;

    expect(confirmWon !== ingestWon).toBe(true);

    const [orderRow] = await drizzle.db
      .select()
      .from(orders)
      .where(eq(orders.id, order.order_id));
    expect(orderRow?.status).toBe('paid');

    const deliveries = await drizzle.db
      .select()
      .from(webhookDeliveries)
      .where(eq(webhookDeliveries.orderId, order.order_id));
    expect(deliveries).toHaveLength(1);
  });

  it('D2 Webhook Backoff & Dead-Letter: 3x 500 -> 4th 200 (count=1), plus 5x 500 dead-letter -> manual replay', async () => {
    const drainDeadline = Date.now() + 8_000;
    while (Date.now() < drainDeadline) {
      const pendingRows = await drizzle.db
        .select({ id: webhookDeliveries.id })
        .from(webhookDeliveries)
        .where(eq(webhookDeliveries.status, 'pending'))
        .limit(1);
      if (pendingRows.length === 0) break;
      await new Promise((r) => setTimeout(r, 50));
    }
    await new Promise((r) => setTimeout(r, 80));

    webhookFailRemaining = 3;
    const beforeCount = receivedWebhooks.length;

    const order1Res = await merchantPost('/v1/orders', {
      merchant_order_ref: `D2-RETRY4-${Date.now()}`,
      base_amount_rial: 910000,
    });
    expect(order1Res.status).toBe(201);
    const order1 = (await order1Res.json()) as { order_id: string; total_amount_rial: number };

    const ingest1Res = await deviceIngest({
      source: 'sms',
      sender: 'BankMelli',
      package_name: null,
      body: `بانک ملی ایران\nانتقال به کارت *1234\nمبلغ: ${order1.total_amount_rial} ریال`,
      bank_ts: new Date().toISOString(),
    });
    expect(ingest1Res.status).toBe(200);

    const deadline4 = Date.now() + 12_000;
    while (receivedWebhooks.length <= beforeCount && Date.now() < deadline4) {
      await new Promise((r) => setTimeout(r, 100));
    }
    expect(receivedWebhooks.length).toBe(beforeCount + 1);
    await new Promise((r) => setTimeout(r, 150));

    const [del4] = await drizzle.db
      .select()
      .from(webhookDeliveries)
      .where(eq(webhookDeliveries.orderId, order1.order_id));
    expect(del4?.status).toBe('sent');
    expect(del4?.attempts).toBe(4);

    // Dead-letter after 5 failures -> then admin replay recovers
    webhookFailRemaining = 5;
    const order2Res = await merchantPost('/v1/orders', {
      merchant_order_ref: `D2-DEAD-${Date.now()}`,
      base_amount_rial: 920000,
    });
    expect(order2Res.status).toBe(201);
    const order2 = (await order2Res.json()) as { order_id: string; total_amount_rial: number };
    const ingest2Res = await deviceIngest({
      source: 'sms',
      sender: 'BankMelli',
      package_name: null,
      body: `بانک ملی ایران\nانتقال به کارت *1234\nمبلغ: ${order2.total_amount_rial} ریال`,
      bank_ts: new Date().toISOString(),
    });
    expect(ingest2Res.status).toBe(200);

    let deadRow: typeof webhookDeliveries.$inferSelect | undefined;
    const deadDeadline = Date.now() + 12_000;
    while (Date.now() < deadDeadline) {
      const rows = await drizzle.db
        .select()
        .from(webhookDeliveries)
        .where(eq(webhookDeliveries.orderId, order2.order_id));
      if (rows[0]?.status === 'failed') {
        deadRow = rows[0];
        break;
      }
      await new Promise((r) => setTimeout(r, 100));
    }
    expect(deadRow?.status).toBe('failed');
    expect(deadRow?.attempts).toBe(5);
    if (!deadRow) return;

    const beforeReplay = receivedWebhooks.length;
    const token = await adminLogin();
    const replayRes = await fetch(`${apiUrl}/v1/admin/webhooks/${deadRow.id}/replay`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(replayRes.status).toBe(200);
    const replayDeadline = Date.now() + 5_000;
    while (receivedWebhooks.length <= beforeReplay && Date.now() < replayDeadline) {
      await new Promise((r) => setTimeout(r, 100));
    }
    expect(receivedWebhooks.length).toBe(beforeReplay + 1);
  });

  it('D7 Expiry vs Payment Race: FOR UPDATE re-checks status === pending without overwriting paid orders', async () => {
    const orderRes = await merchantPost('/v1/orders', {
      merchant_order_ref: `D7-RACE-${Date.now()}`,
      base_amount_rial: 730000,
    });
    const order = (await orderRes.json()) as { order_id: string; total_amount_rial: number };

    // Simulate order having just reached expires_at at T+29:59.999 while payment arrives simultaneously
    const pastExpires = new Date(Date.now() - 1000);
    await drizzle.db
      .update(orders)
      .set({ expiresAt: pastExpires })
      .where(eq(orders.id, order.order_id));

    await Promise.all([
      expiryProcessor.expireOrderById(order.order_id, new Date()),
      deviceIngest({
        source: 'sms',
        sender: 'BankMelli',
        package_name: null,
        body: `بانک ملی ایران\nانتقال به کارت *1234\nمبلغ: ${order.total_amount_rial} ریال`,
        bank_ts: new Date().toISOString(),
      }),
    ]);

    const [afterRace] = await drizzle.db
      .select()
      .from(orders)
      .where(eq(orders.id, order.order_id));
    expect(['paid', 'cooling', 'expired']).toContain(afterRace?.status);

    // Explicitly verify paid order cannot be overwritten into cooling/expired
    if (afterRace?.status === 'paid') {
      const secondExpiry = await expiryProcessor.expireOrderById(order.order_id, new Date());
      expect(secondExpiry).toEqual({ movedToCooling: 0, movedToExpired: 0 });
      const [stillPaid] = await drizzle.db
        .select()
        .from(orders)
        .where(eq(orders.id, order.order_id));
      expect(stillPaid?.status).toBe('paid');
    }
  });

  it('D6 Pool Leak Check: 100 concurrent DB transactions leave bounded connections cleanly released', async () => {
    await Promise.all(
      Array.from({ length: 100 }, () =>
        drizzle.db.transaction(async (tx) => {
          await tx.execute(sql`SELECT 1`);
        }),
      ),
    );
    const activityRes = await drizzle.db.execute(
      sql`SELECT count(*)::int AS active_conns FROM pg_stat_activity WHERE datname = current_database()`,
    );
    const activeConns =
      (activityRes.rows[0] as { active_conns?: number } | undefined)?.active_conns ?? 0;
    expect(activeConns).toBeGreaterThan(0);
    expect(activeConns).toBeLessThanOrEqual(25);
  });

  it('B6, D4 & D10: unknown route returns application/problem+json, >2B rial rejected, non-ZIP APK rejected, download token single-use', async () => {
    // D10: 404 is strict RFC 7807 JSON, never HTML
    const notFoundRes = await fetch(`${apiUrl}/v1/nonexistent-endpoint-check`);
    expect(notFoundRes.status).toBe(404);
    expect(notFoundRes.headers.get('content-type')).toContain('application/problem+json');
    const nfJson = (await notFoundRes.json()) as { status: number; title: string };
    expect(nfJson.status).toBe(404);

    // D4: exceeding MAX_ORDER_AMOUNT_RIAL rejected cleanly
    const tooBigRes = await merchantPost('/v1/orders', {
      merchant_order_ref: `D4-BIG-${Date.now()}`,
      base_amount_rial: MAX_ORDER_AMOUNT_RIAL + 1,
    });
    expect(tooBigRes.status).toBe(400);

    // B6: reject non-ZIP APK upload + enforce single-use APK download token
    const token = await adminLogin();
    const badFd = new FormData();
    badFd.append('version_code', '99');
    badFd.append('version_name', '9.9.9');
    badFd.append('min_supported_version_code', '1');
    badFd.append('force', 'false');
    badFd.append('notes', 'malicious non-apk');
    badFd.append('file', new Blob([Buffer.from('#!/bin/sh\necho bad\n', 'utf8')]), 'evil.apk');
    const badPub = await fetch(`${apiUrl}/v1/admin/app-releases`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: badFd,
    });
    expect(badPub.status).toBe(400);

    // Valid APK download token succeeds once and fails 401 on 2nd use
    const ts = String(Math.floor(Date.now() / 1000));
    const nonce = crypto.randomUUID();
    const sig = signDevice('', ts, nonce);
    const latestRes = await fetch(`${apiUrl}/v1/app/latest`, {
      method: 'GET',
      headers: {
        'X-Device-Id': seeded.deviceId,
        'X-Timestamp': ts,
        'X-Nonce': nonce,
        'X-Signature': sig,
      },
    });
    expect(latestRes.status).toBe(200);
    const latest = (await latestRes.json()) as { apk_url: string };

    const dl1 = await fetch(latest.apk_url);
    expect(dl1.status).toBe(200);
    const dl2 = await fetch(latest.apk_url);
    expect(dl2.status).toBe(401);
  });
});
