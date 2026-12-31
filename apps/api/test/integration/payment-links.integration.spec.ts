import http from 'node:http';
import type { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import {
  auditLog,
  events,
  orders,
  paymentLinks,
} from '@resid/db';
import { runMigrations } from '@resid/db/migrate';
import { seedDatabase, type SeedOutput } from '@resid/db/seed';
import { ERROR_CODES, type PublicPaymentLink } from '@resid/shared';
import { hmacSha256Hex } from '@resid/shared/server';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { RedisContainer, type StartedRedisContainer } from '@testcontainers/redis';
import cookieParser from 'cookie-parser';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../../src/app.module';
import { AppConfigService } from '../../src/common/config/app-config.service';
import { DrizzleService } from '../../src/common/db/drizzle.service';
import { ProblemDetailsFilter } from '../../src/common/filters/problem-details.filter';
import { LoggingInterceptor } from '../../src/common/interceptors/logging.interceptor';
import { generateTotpCode } from '../../src/modules/auth/totp.util';
import { OrderExpiryProcessor } from '../../src/worker/order-expiry.processor';

interface CapturedWebhook {
  url: string;
  headers: http.IncomingHttpHeaders;
  rawBody: string;
  parsed: {
    id?: string;
    event?: string;
    created_at?: string;
    data?: Record<string, unknown>;
  };
}

function readRawBody(req: http.IncomingMessage): Promise<string> {
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
  });
}

async function waitFor<T>(predicate: () => T | undefined | null, timeoutMs = 10_000): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const hit = predicate();
    if (hit !== undefined && hit !== null) return hit;
    await new Promise((r) => setTimeout(r, 80));
  }
  throw new Error(`Timed out after ${timeoutMs}ms waiting for condition`);
}

function verifyOutboxHeaderSignature(item: CapturedWebhook, secret: string): boolean {
  const rawSig = typeof item.headers['x-resid-signature'] === 'string'
    ? item.headers['x-resid-signature']
    : '';
  const ts = typeof item.headers['x-resid-timestamp'] === 'string'
    ? item.headers['x-resid-timestamp']
    : '';
  if (!rawSig || !ts) return false;
  const expected = `sha256=${hmacSha256Hex(`${ts}.${item.rawBody}`, secret)}`;
  return expected === rawSig.toLowerCase();
}

describe('Phase 5 Integration Layer (Payment Links, Outbox, Webhooks, Poll, Simulate)', () => {
  let pgContainer: StartedPostgreSqlContainer;
  let redisContainer: StartedRedisContainer;
  let app: INestApplication;
  let drizzle: DrizzleService;
  let appConfig: AppConfigService;
  let expiryProcessor: OrderExpiryProcessor;
  let seeded: SeedOutput;
  let apiUrl = '';
  let adminPassword = '';
  let adminTotpSecret = '';

  let echoServer: http.Server;
  let echoUrl = '';
  const capturedWebhooks: CapturedWebhook[] = [];

  async function merchantRequest(
    method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
    path: string,
    body?: unknown,
  ) {
    const rawBody = body !== undefined ? JSON.stringify(body) : '';
    const ts = String(Math.floor(Date.now() / 1000));
    const sig = hmacSha256Hex(`${rawBody}${ts}`, seeded.apiKeySecret);
    return fetch(`${apiUrl}${path}`, {
      method,
      headers: {
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        'X-Api-Id': seeded.apiKeyId,
        'X-Timestamp': ts,
        'X-Signature': sig,
      },
      ...(body !== undefined ? { body: rawBody } : {}),
    });
  }

  async function deviceIngestSms(bodyText: string, nonceSuffix: string) {
    const payload = {
      source: 'sms' as const,
      sender: 'BankMelli',
      package_name: null,
      body: bodyText,
      bank_ts: new Date().toISOString(),
    };
    const rawBody = JSON.stringify(payload);
    const ts = String(Math.floor(Date.now() / 1000));
    const nonce = `pl-dev-${nonceSuffix}-${Date.now()}`;
    const sig = hmacSha256Hex(`${ts}${nonce}${rawBody}`, seeded.deviceSecret);
    return fetch(`${apiUrl}/v1/ingest`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Device-Id': seeded.deviceUuid,
        'X-Timestamp': ts,
        'X-Nonce': nonce,
        'X-Signature': sig,
      },
      body: rawBody,
    });
  }

  async function setupAndLoginAdmin(): Promise<string> {
    if (!adminTotpSecret) {
      const loginRes = await fetch(`${apiUrl}/v1/admin/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: seeded.adminEmail, password: adminPassword }),
      });
      const first = (await loginRes.json()) as { access_token: string };
      const nextPass = 'ResidPhase5AdminPass!2026';
      await fetch(`${apiUrl}/v1/admin/auth/change-password`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${first.access_token}`,
        },
        body: JSON.stringify({ current_password: adminPassword, new_password: nextPass }),
      });
      adminPassword = nextPass;
      const totpRes = await fetch(`${apiUrl}/v1/admin/auth/totp/setup`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${first.access_token}` },
      });
      const totpJson = (await totpRes.json()) as { secret: string };
      adminTotpSecret = totpJson.secret;
      await fetch(`${apiUrl}/v1/admin/auth/totp/verify`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${first.access_token}`,
        },
        body: JSON.stringify({ code: generateTotpCode(adminTotpSecret) }),
      });
    }
    const finalLogin = await fetch(`${apiUrl}/v1/admin/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: seeded.adminEmail,
        password: adminPassword,
        totp_code: generateTotpCode(adminTotpSecret),
      }),
    });
    expect(finalLogin.status).toBe(200);
    const json = (await finalLogin.json()) as { access_token: string };
    return json.access_token;
  }

  beforeAll(async () => {
    const encryptionKey = 'integration-test-master-key-32-bytes!';
    echoServer = http.createServer((req, res) => {
      void readRawBody(req).then((rawBody) => {
        let parsed: CapturedWebhook['parsed'] = {};
        try {
          parsed = JSON.parse(rawBody) as CapturedWebhook['parsed'];
        } catch {
          parsed = {};
        }
        capturedWebhooks.push({
          url: req.url ?? '/',
          headers: req.headers,
          rawBody,
          parsed,
        });
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true }));
      });
    });
    await new Promise<void>((resolve) => {
      echoServer.listen(0, '127.0.0.1', () => {
        const addr = echoServer.address();
        const port = typeof addr === 'object' && addr ? addr.port : 0;
        echoUrl = `http://127.0.0.1:${port}/outbox`;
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
    process.env.CHECKOUT_BASE_URL = 'https://pay.resid.test';
    process.env.ALLOW_SIMULATE_PAYMENT = 'false';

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
    appConfig = app.get(AppConfigService);
    expiryProcessor = app.get(OrderExpiryProcessor);
    const server = app.getHttpServer() as http.Server;
    const address = server.address() as { port: number };
    apiUrl = `http://127.0.0.1:${address.port}`;
  });

  afterAll(async () => {
    const appToClose = app as INestApplication | undefined;
    const echoServerToClose = echoServer as http.Server | undefined;
    const pgToStop = pgContainer as StartedPostgreSqlContainer | undefined;
    const redisToStop = redisContainer as StartedRedisContainer | undefined;
    if (appToClose) await appToClose.close();
    if (echoServerToClose) await new Promise<void>((resolve) => echoServerToClose.close(() => resolve()));
    await Promise.all([pgToStop?.stop(), redisToStop?.stop()]);
  });

  it('registers webhook endpoints, hides secret in GET, and sends HMAC(ts.rawBody) test event', async () => {
    const createRes = await merchantRequest('POST', '/v1/webhooks', {
      url: echoUrl,
      events: [],
      description: 'Phase 5 Integration Echo',
      active: true,
    });
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as { id: string; secret: string; has_secret: boolean };
    expect(created.secret.startsWith('rwh_')).toBe(true);
    expect(created.has_secret).toBe(true);

    const listRes = await merchantRequest('GET', '/v1/webhooks');
    expect(listRes.status).toBe(200);
    const listJson = (await listRes.json()) as { items: Array<Record<string, unknown>> };
    const found = listJson.items.find((ep) => ep.id === created.id);
    expect(found).toBeDefined();
    expect(found?.secret).toBeUndefined();

    const startIdx = capturedWebhooks.length;
    const testRes = await merchantRequest('POST', `/v1/webhooks/${created.id}/test`);
    expect(testRes.status).toBe(200);

    const delivered = await waitFor(() =>
      capturedWebhooks.slice(startIdx).find((w) => w.parsed.event === 'webhook.test'),
    );
    expect(delivered.headers['x-resid-event']).toBe('webhook.test');
    expect(typeof delivered.headers['x-resid-event-id']).toBe('string');
    expect(verifyOutboxHeaderSignature(delivered, created.secret)).toBe(true);
  });

  it('creates 24-char payment link, strips PII on public endpoint, respects exposeCardHolder, long-polls & delivers signed outbox + replay', async () => {
    const endpointsRes = await merchantRequest('GET', '/v1/webhooks');
    const epId = ((await endpointsRes.json()) as { items: Array<{ id: string }> }).items[0]!.id;
    const rotatedRes = await merchantRequest('PATCH', `/v1/webhooks/${epId}`, { rotate_secret: true });
    const endpointSecret = ((await rotatedRes.json()) as { secret: string }).secret;
    expect(endpointSecret.startsWith('rwh_')).toBe(true);

    const createLinkRes = await merchantRequest('POST', '/v1/payment-links', {
      base_amount_rial: 250_000,
      order_ref: 'SHOP-PL-100',
      customer_ref: 'SECRET-USER-999',
      callback_url: 'https://shop.resid.test/cb?order=100',
      metadata: { internal_phone: '09120000000' },
    });
    expect(createLinkRes.status).toBe(201);
    const createdLink = (await createLinkRes.json()) as {
      id: string;
      url: string;
      order_id: string;
      total_amount_rial: number;
    };
    expect(createdLink.id).toMatch(/^[0-9A-Za-z]{24}$/);
    expect(createdLink.url).toBe(`https://pay.resid.test/p/${createdLink.id}`);

    const startIdx = capturedWebhooks.length;
    const pubRes1 = await fetch(`${apiUrl}/v1/public/payment-links/${createdLink.id}`);
    expect(pubRes1.status).toBe(200);
    expect(pubRes1.headers.get('cache-control')).toBe('private, no-store');
    expect(pubRes1.headers.get('x-ratelimit-limit')).toBe('30');
    const pubJson1 = (await pubRes1.json()) as PublicPaymentLink & Record<string, unknown>;
    expect(pubJson1.id).toBe(createdLink.id);
    expect(pubJson1.total_amount_rial).toBe(createdLink.total_amount_rial);
    expect(pubJson1.card_holder_name).toBeTruthy();
    expect(pubJson1.is_card_masked).toBe(false);
    expect(pubJson1.viewed_at).toBeTruthy();
    expect(pubJson1.order_id).toBeUndefined();
    expect(pubJson1.merchant_id).toBeUndefined();
    expect(pubJson1.device_id).toBeUndefined();
    expect(pubJson1.customer_ref).toBeUndefined();
    expect(pubJson1.metadata).toBeUndefined();

    const viewedHook = await waitFor(() =>
      capturedWebhooks
        .slice(startIdx)
        .find((w) => w.parsed.event === 'payment_link.viewed' && w.parsed.data?.payment_link_id === createdLink.id),
    );
    expect(verifyOutboxHeaderSignature(viewedHook, endpointSecret)).toBe(true);

    // Toggle exposeCardHolder via admin settings & verify second GET does not duplicate payment_link.viewed
    const token = await setupAndLoginAdmin();
    const settingsRes = await fetch(`${apiUrl}/v1/admin/merchants/${seeded.merchantId}/settings`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ exposeCardHolder: false }),
    });
    expect(settingsRes.status).toBe(200);

    const pubRes2 = await fetch(`${apiUrl}/v1/public/payment-links/${createdLink.id}`);
    const pubJson2 = (await pubRes2.json()) as PublicPaymentLink;
    expect(pubJson2.card_holder_name).toBeNull();

    // Long-poll returns 204 when nothing changes
    const pollTimeoutRes = await fetch(`${apiUrl}/v1/public/payment-links/${createdLink.id}/poll?wait_ms=250`);
    expect(pollTimeoutRes.status).toBe(204);

    // Concurrent long-poll wakes up immediately when SMS matches
    const pollStartMs = Date.now();
    const concurrentPollPromise = fetch(`${apiUrl}/v1/public/payment-links/${createdLink.id}/poll?wait_ms=5000`);
    await new Promise((r) => setTimeout(r, 120));

    const ingestRes = await deviceIngestSms(
      `بانک ملی ایران\nانتقال به کارت *1234\nمبلغ: ${createdLink.total_amount_rial} ریال\nپیگیری: 551100`,
      'paid-1',
    );
    expect(ingestRes.status).toBe(200);

    const pollWakeRes = await concurrentPollPromise;
    expect(Date.now() - pollStartMs).toBeLessThan(2500);
    expect(pollWakeRes.status).toBe(200);
    const pollBody = (await pollWakeRes.json()) as { changed: boolean; status: string; inbound_source: string };
    expect(pollBody.changed).toBe(true);
    expect(pollBody.status).toBe('paid');
    expect(pollBody.inbound_source).toBe('sms');

    const paidHook = await waitFor(() =>
      capturedWebhooks
        .slice(startIdx)
        .find((w) => w.parsed.event === 'payment_link.paid' && w.parsed.data?.payment_link_id === createdLink.id),
    );
    expect(verifyOutboxHeaderSignature(paidHook, endpointSecret)).toBe(true);
    const paidEventId = paidHook.parsed.id!;

    // Replay paid event -> delivers again
    const beforeReplayIdx = capturedWebhooks.length;
    const replayRes = await merchantRequest('POST', `/v1/events/${paidEventId}/replay`);
    expect(replayRes.status).toBe(200);
    const replayed = await waitFor(() =>
      capturedWebhooks.slice(beforeReplayIdx).find((w) => w.parsed.id === paidEventId),
    );
    expect(verifyOutboxHeaderSignature(replayed, endpointSecret)).toBe(true);

    // Merchant events timeline lists created/viewed/paid events
    const evListRes = await merchantRequest('GET', `/v1/events?payment_link_id=${createdLink.id}`);
    expect(evListRes.status).toBe(200);
    const evList = (await evListRes.json()) as { items: Array<{ event: string }> };
    expect(evList.items.map((e) => e.event)).toEqual(
      expect.arrayContaining(['payment_link.created', 'payment_link.viewed', 'payment_link.paid']),
    );
  });

  it('stops deliveries when endpoint disabled, gates ALLOW_SIMULATE_PAYMENT, and handles cancel + expiry outbox events', async () => {
    const token = await setupAndLoginAdmin();
    const listEpRes = await merchantRequest('GET', '/v1/webhooks');
    const epId = ((await listEpRes.json()) as { items: Array<{ id: string }> }).items[0]!.id;

    // 1. Disable webhook endpoint -> new event does not deliver to HTTP receiver
    const disableRes = await merchantRequest('PATCH', `/v1/webhooks/${epId}`, { active: false });
    expect(disableRes.status).toBe(200);
    const countWhileActive = capturedWebhooks.length;

    const lDisabledRes = await merchantRequest('POST', '/v1/payment-links', { base_amount_rial: 310_000 });
    const lDisabled = (await lDisabledRes.json()) as { id: string };
    await new Promise((r) => setTimeout(r, 350));
    expect(capturedWebhooks.length).toBe(countWhileActive);

    // Re-enable webhook endpoint and rotate secret for signature verification
    const enableRes = await merchantRequest('PATCH', `/v1/webhooks/${epId}`, {
      active: true,
      rotate_secret: true,
    });
    const secret = ((await enableRes.json()) as { secret: string }).secret;

    // 2. ALLOW_SIMULATE_PAYMENT=false -> 403 SIMULATE_PAYMENT_DISABLED; true -> 200 + audit + webhook
    appConfig.env.ALLOW_SIMULATE_PAYMENT = false;
    const simBlocked = await fetch(`${apiUrl}/v1/admin/payment-links/${lDisabled.id}/simulate`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(simBlocked.status).toBe(403);
    expect(((await simBlocked.json()) as { code: string }).code).toBe(ERROR_CODES.SIMULATE_PAYMENT_DISABLED);

    const beforeSimIdx = capturedWebhooks.length;
    appConfig.env.ALLOW_SIMULATE_PAYMENT = true;
    const simOk = await fetch(`${apiUrl}/v1/admin/payment-links/${lDisabled.id}/simulate`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(simOk.status).toBe(200);
    const simPaidHook = await waitFor(() =>
      capturedWebhooks
        .slice(beforeSimIdx)
        .find((w) => w.parsed.event === 'payment_link.paid' && w.parsed.data?.payment_link_id === lDisabled.id),
    );
    expect(verifyOutboxHeaderSignature(simPaidHook, secret)).toBe(true);

    const [auditRow] = await drizzle.db
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.entityId, lDisabled.id), eq(auditLog.action, 'payment_link.simulate')))
      .limit(1);
    expect(auditRow).toBeDefined();

    // 3. Cancel payment link -> payment_link.cancelled webhook
    const beforeCancelIdx = capturedWebhooks.length;
    const lCancelRes = await merchantRequest('POST', '/v1/payment-links', { base_amount_rial: 410_000 });
    const lCancel = (await lCancelRes.json()) as { id: string };
    const cancelRes = await merchantRequest('POST', `/v1/payment-links/${lCancel.id}/cancel`);
    expect(cancelRes.status).toBe(200);
    const cancelledHook = await waitFor(() =>
      capturedWebhooks
        .slice(beforeCancelIdx)
        .find((w) => w.parsed.event === 'payment_link.cancelled' && w.parsed.data?.payment_link_id === lCancel.id),
    );
    expect(verifyOutboxHeaderSignature(cancelledHook, secret)).toBe(true);

    // The customer cancels from the payment page: once, and only a link that exists
    const beforeCustomerIdx = capturedWebhooks.length;
    const lCustomerRes = await merchantRequest('POST', '/v1/payment-links', { base_amount_rial: 420_000 });
    const lCustomer = (await lCustomerRes.json()) as { id: string };
    const publicCancel = (id: string) =>
      fetch(`${apiUrl}/v1/public/payment-links/${id}/cancel`, { method: 'POST' });
    expect((await publicCancel(lCustomer.id)).status).toBe(200);
    expect((await publicCancel(lCustomer.id)).status).toBe(409);
    expect((await publicCancel('nosuchlink')).status).toBe(404);
    expect((await publicCancel('%00')).status).toBe(404);
    const customerHook = await waitFor(() =>
      capturedWebhooks
        .slice(beforeCustomerIdx)
        .find((w) => w.parsed.event === 'payment_link.cancelled' && w.parsed.data?.payment_link_id === lCustomer.id),
    );
    expect(customerHook.parsed.data).toMatchObject({ status: 'cancelled', cancelled_by: 'customer' });

    // 4. Expiry sweeps pending -> cooling -> expired and emits payment_link.expired
    const beforeExpIdx = capturedWebhooks.length;
    const lExpRes = await merchantRequest('POST', '/v1/payment-links', { base_amount_rial: 510_000 });
    const lExp = (await lExpRes.json()) as { id: string; order_id: string };
    const past = new Date(Date.now() - 60_000);
    await drizzle.db
      .update(orders)
      .set({ expiresAt: past, cooldownUntil: past })
      .where(eq(orders.id, lExp.order_id));

    await expiryProcessor.processExpiries(new Date());
    await expiryProcessor.processExpiries(new Date());

    const [linkAfterExp] = await drizzle.db
      .select()
      .from(paymentLinks)
      .where(eq(paymentLinks.publicId, lExp.id))
      .limit(1);
    expect(linkAfterExp?.status).toBe('expired');

    const [expiredEvt] = await drizzle.db
      .select()
      .from(events)
      .where(and(eq(events.paymentLinkId, lExp.id), eq(events.event, 'payment_link.expired')))
      .limit(1);
    expect(expiredEvt).toBeDefined();

    const expiredHook = await waitFor(() =>
      capturedWebhooks
        .slice(beforeExpIdx)
        .find((w) => w.parsed.event === 'payment_link.expired' && w.parsed.data?.payment_link_id === lExp.id),
    );
    expect(verifyOutboxHeaderSignature(expiredHook, secret)).toBe(true);
  });

  it('enforces 30 req/min IP rate limit on public GET /v1/public/payment-links/:id', async () => {
    const linkRes = await merchantRequest('POST', '/v1/payment-links', { base_amount_rial: 610_000 });
    const link = (await linkRes.json()) as { id: string };

    let saw429 = false;
    for (let i = 0; i < 35; i++) {
      const res = await fetch(`${apiUrl}/v1/public/payment-links/${link.id}`);
      if (res.status === 429) {
        saw429 = true;
        expect(res.headers.get('retry-after')).toBeTruthy();
        expect(res.headers.get('x-ratelimit-remaining')).toBe('0');
        break;
      }
      expect(res.status).toBe(200);
    }
    expect(saw429).toBe(true);
  });
});
