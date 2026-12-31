import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import type { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { inboundMessages, orders, plans } from '@resid/db';
import { runMigrations } from '@resid/db/migrate';
import { seedDatabase, type SeedOutput } from '@resid/db/seed';
import { computeOrderFeeRial, type PublicPaymentLink } from '@resid/shared';
import { hmacSha256Hex, verifyReturnSignature } from '@resid/shared/server';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { RedisContainer, type StartedRedisContainer } from '@testcontainers/redis';
import cookieParser from 'cookie-parser';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../../src/app.module';
import { DrizzleService } from '../../src/common/db/drizzle.service';
import { ProblemDetailsFilter } from '../../src/common/filters/problem-details.filter';
import { LoggingInterceptor } from '../../src/common/interceptors/logging.interceptor';
import { generateTotpCode } from '../../src/modules/auth/totp.util';

interface CapturedWebhook {
  headers: http.IncomingHttpHeaders;
  rawBody: string;
  parsed: { event?: string; data?: Record<string, unknown> };
}

interface ProvisionedShop {
  merchantId: string;
  token: string;
  apiKeyId: string;
  apiKeySecret: string;
  cardId: string;
  deviceId: string;
  deviceUuid: string;
  deviceSecret: string;
}

function readRawBody(req: http.IncomingMessage): Promise<string> {
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
  });
}

async function waitFor<T>(predicate: () => T | undefined | null, timeoutMs = 12_000): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const hit = predicate();
    if (hit !== undefined && hit !== null) return hit;
    await new Promise((r) => setTimeout(r, 80));
  }
  throw new Error(`Timed out after ${timeoutMs}ms waiting for webhook`);
}

describe('Phase 7 Multi-Merchant E2E: IDOR Sweep, Brand+Return, Plans/Fees/Settlement & Public APK', () => {
  let pgContainer: StartedPostgreSqlContainer;
  let redisContainer: StartedRedisContainer;
  let app: INestApplication;
  let drizzle: DrizzleService;
  let seeded: SeedOutput;
  let apiUrl = '';
  let adminPassword = '';
  let ownerToken = '';
  let tmpBrandsDir = '';
  let tmpReleasesDir = '';
  let echoServer: http.Server;
  let echoUrl = '';
  const capturedWebhooks: CapturedWebhook[] = [];

  let shopA: ProvisionedShop;
  let shopBToken = '';
  let shopBMerchantId = '';

  async function apiRequest(urlPath: string, init: RequestInit): Promise<Response> {
    return fetch(`${apiUrl}${urlPath}`, init);
  }

  async function getOwnerToken(): Promise<string> {
    if (ownerToken) return ownerToken;
    const r1 = await apiRequest('/v1/admin/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: seeded.adminEmail, password: adminPassword }),
    });
    const first = (await r1.json()) as { access_token: string };
    const nextPass = 'ResidPhase7OwnerPass!2026';
    await fetch(`${apiUrl}/v1/admin/auth/change-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${first.access_token}` },
      body: JSON.stringify({ current_password: adminPassword, new_password: nextPass }),
    });
    adminPassword = nextPass;
    const rTotp = await apiRequest('/v1/admin/auth/totp/setup', {
      method: 'POST',
      headers: { Authorization: `Bearer ${first.access_token}` },
    });
    const totp = (await rTotp.json()) as { secret: string };
    await fetch(`${apiUrl}/v1/admin/auth/totp/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${first.access_token}` },
      body: JSON.stringify({ code: generateTotpCode(totp.secret) }),
    });
    const finalRes = await apiRequest('/v1/admin/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: seeded.adminEmail,
        password: adminPassword,
        totp_code: generateTotpCode(totp.secret),
      }),
    });
    expect(finalRes.status).toBe(200);
    const json = (await finalRes.json()) as { access_token: string };
    ownerToken = json.access_token;
    return ownerToken;
  }

  async function onboardMerchant(email: string, tempPass: string): Promise<string> {
    const r1 = await apiRequest('/v1/admin/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: tempPass }),
    });
    expect(r1.status).toBe(200);
    const first = (await r1.json()) as { access_token: string; requires_security_setup: boolean };
    expect(first.requires_security_setup).toBe(true);

    const blocked = await fetch(`${apiUrl}/v1/merchant/summary`, {
      headers: { Authorization: `Bearer ${first.access_token}` },
    });
    expect(blocked.status).toBe(403);

    const strongPass = `ShopPass#${crypto.randomBytes(6).toString('hex')}!9`;
    await fetch(`${apiUrl}/v1/admin/auth/change-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${first.access_token}` },
      body: JSON.stringify({ current_password: tempPass, new_password: strongPass }),
    });
    const rSetup = await apiRequest('/v1/admin/auth/totp/setup', {
      method: 'POST',
      headers: { Authorization: `Bearer ${first.access_token}` },
    });
    const setup = (await rSetup.json()) as { secret: string };
    const verifyRes = await fetch(`${apiUrl}/v1/admin/auth/totp/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${first.access_token}` },
      body: JSON.stringify({ code: generateTotpCode(setup.secret) }),
    });
    expect(verifyRes.status).toBe(201);

    const unlocked = await fetch(`${apiUrl}/v1/merchant/summary`, {
      headers: { Authorization: `Bearer ${first.access_token}` },
    });
    expect(unlocked.status).toBe(200);
    return first.access_token;
  }

  async function hmacPost(keyId: string, keySecret: string, urlPath: string, payload: unknown) {
    const rawBody = JSON.stringify(payload);
    const ts = String(Math.floor(Date.now() / 1000));
    const sig = hmacSha256Hex(`${rawBody}${ts}`, keySecret);
    return fetch(`${apiUrl}${urlPath}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Api-Id': keyId, 'X-Timestamp': ts, 'X-Signature': sig },
      body: rawBody,
    });
  }

  async function ingestSms(shop: ProvisionedShop, bodyText: string, sender = 'BankMelli') {
    const payload = {
      source: 'sms' as const,
      sender,
      package_name: null,
      body: bodyText,
      bank_ts: new Date().toISOString(),
    };
    const rawBody = JSON.stringify(payload);
    const ts = String(Math.floor(Date.now() / 1000));
    const nonce = `p7-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const sig = hmacSha256Hex(`${ts}${nonce}${rawBody}`, shop.deviceSecret);
    return fetch(`${apiUrl}/v1/ingest`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Device-Id': shop.deviceUuid,
        'X-Timestamp': ts,
        'X-Nonce': nonce,
        'X-Signature': sig,
      },
      body: rawBody,
    });
  }

  beforeAll(async () => {
    tmpBrandsDir = await fs.mkdtemp(path.join(os.tmpdir(), 'resid-p7-brands-'));
    tmpReleasesDir = await fs.mkdtemp(path.join(os.tmpdir(), 'resid-p7-releases-'));
    const encryptionKey = 'phase7-integration-master-key-32bytes';

    echoServer = http.createServer((req, res) => {
      void readRawBody(req).then((rawBody) => {
        let parsed: CapturedWebhook['parsed'] = {};
        try {
          parsed = JSON.parse(rawBody) as CapturedWebhook['parsed'];
        } catch {
          parsed = {};
        }
        capturedWebhooks.push({ headers: req.headers, rawBody, parsed });
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true }));
      });
    });
    await new Promise<void>((resolve) => {
      echoServer.listen(0, '127.0.0.1', () => {
        const addr = echoServer.address();
        const port = typeof addr === 'object' && addr ? addr.port : 0;
        echoUrl = `http://127.0.0.1:${port}/webhook`;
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
    process.env.APP_BRANDS_DIR = tmpBrandsDir;
    process.env.APP_RELEASES_DIR = tmpReleasesDir;
    process.env.RUN_WORKERS = 'true';
    process.env.LOG_LEVEL = 'silent';
    process.env.WEBHOOK_BACKOFF_MS = '80';
    process.env.CHECKOUT_BASE_URL = 'https://pay.resid.test';

    await runMigrations(dbUrl);
    seeded = await seedDatabase(dbUrl, encryptionKey);
    adminPassword = seeded.adminPassword;

    app = await NestFactory.create(AppModule, { rawBody: true, logger: ['error', 'warn'], abortOnError: false });
    app.use(cookieParser());
    app.useGlobalFilters(new ProblemDetailsFilter());
    app.useGlobalInterceptors(app.get(LoggingInterceptor));
    await app.listen(0, '127.0.0.1');

    drizzle = app.get(DrizzleService);
    const server = app.getHttpServer() as http.Server;
    const address = server.address() as { port: number };
    apiUrl = `http://127.0.0.1:${address.port}`;

    const owner = await getOwnerToken();
    const ts = Date.now();
    const merchARes = await apiRequest('/v1/admin/merchants', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${owner}` },
      body: JSON.stringify({ name: 'فروشگاه آلفا', slug: `alpha-${ts}` }),
    });
    const merchA = (await merchARes.json()) as { id: string };
    const merchBRes = await apiRequest('/v1/admin/merchants', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${owner}` },
      body: JSON.stringify({ name: 'فروشگاه بتا', slug: `beta-${ts}` }),
    });
    const merchB = (await merchBRes.json()) as { id: string };
    shopBMerchantId = merchB.id;

    const invARes = await apiRequest(`/v1/admin/merchants/${merchA.id}/users/merchant-account`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${owner}` },
      body: JSON.stringify({ email: `alpha-${ts}@shop.ir` }),
    });
    const invA = (await invARes.json()) as { email: string; temporary_password: string };
    const invBRes = await apiRequest(`/v1/admin/merchants/${merchB.id}/users/merchant-account`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${owner}` },
      body: JSON.stringify({ email: `beta-${ts}@shop.ir` }),
    });
    const invB = (await invBRes.json()) as { email: string; temporary_password: string };

    const tokenA = await onboardMerchant(invA.email, invA.temporary_password);
    shopBToken = await onboardMerchant(invB.email, invB.temporary_password);

    const cardARes = await apiRequest('/v1/merchant/cards', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({
        bank_code: 'melli',
        card_number: '6037997511112222',
        sheba: 'IR120170000000111122223333',
        owner_name: 'حسین علی‌زاده',
      }),
    });
    expect(cardARes.status).toBe(201);
    const cardA = (await cardARes.json()) as { id: string };

    const devRes = await apiRequest('/v1/merchant/devices', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({ card_id: cardA.id, label: 'گوشی صندوق آلفا' }),
    });
    expect(devRes.status).toBe(201);
    const devCreate = (await devRes.json()) as { id: string; pairing_code: string };

    const deviceUuid = `alpha-phone-${ts}`;
    const devPairRes = await apiRequest('/v1/device/pair', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pairing_code: devCreate.pairing_code, device_uuid: deviceUuid }),
    });
    expect(devPairRes.status).toBe(200);
    const devPair = (await devPairRes.json()) as { device_secret: string };

    const keyRes = await apiRequest('/v1/merchant/api-keys', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({ scopes: ['orders:read', 'orders:write', 'payment_links:write', 'webhooks:manage'] }),
    });
    expect(keyRes.status).toBe(201);
    const keyJson = (await keyRes.json()) as { key_id: string; key_secret: string };

    shopA = {
      merchantId: merchA.id,
      token: tokenA,
      apiKeyId: keyJson.key_id,
      apiKeySecret: keyJson.key_secret,
      cardId: cardA.id,
      deviceId: devCreate.id,
      deviceUuid,
      deviceSecret: devPair.device_secret,
    };
  });

  afterAll(async () => {
    const appToClose = app as INestApplication | undefined;
    const echoServerToClose = echoServer as http.Server | undefined;
    const pgToStop = pgContainer as StartedPostgreSqlContainer | undefined;
    const redisToStop = redisContainer as StartedRedisContainer | undefined;
    if (appToClose) await appToClose.close();
    if (echoServerToClose) await new Promise<void>((resolve) => echoServerToClose.close(() => resolve()));
    await Promise.all([
      pgToStop?.stop(),
      redisToStop?.stop(),
      fs.rm(tmpBrandsDir, { recursive: true, force: true }),
      fs.rm(tmpReleasesDir, { recursive: true, force: true }),
    ]);
  });

  it('F1 IDOR & Owner Console Isolation Sweep: Merchant B cannot read/mutate Shop A or access /v1/admin/*', async () => {
    const ordRes = await hmacPost(shopA.apiKeyId, shopA.apiKeySecret, '/v1/orders', {
      merchant_order_ref: `IDOR-${Date.now()}`,
      base_amount_rial: 120_000,
    });
    expect(ordRes.status).toBe(201);
    const ord = (await ordRes.json()) as { order_id: string };

    const epRes = await apiRequest('/v1/merchant/webhooks/endpoints', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${shopA.token}` },
      body: JSON.stringify({ url: echoUrl, events: [], active: true }),
    });
    expect(epRes.status).toBe(201);
    const ep = (await epRes.json()) as { id: string };
    const testRes = await apiRequest(`/v1/merchant/webhooks/endpoints/${ep.id}/test`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${shopA.token}` },
    });
    expect(testRes.status).toBe(200);
    const testEvt = (await testRes.json()) as { event_id: string; delivery_ids: string[] };

    const [unmRow] = await drizzle.db
      .insert(inboundMessages)
      .values({
        merchantId: shopA.merchantId,
        deviceId: shopA.deviceId,
        cardId: shopA.cardId,
        source: 'sms',
        dedupeHash: `idor-inb-${Date.now()}`,
        sender: 'BankMelli',
        body: 'واریز نامشخص 55555 ریال',
        bankTs: new Date(),
        receivedAt: new Date(),
        matchStatus: 'unmatched',
      })
      .returning({ id: inboundMessages.id });
    expect(unmRow).toBeDefined();

    const probes: Array<[string, RequestInit]> = [
      [`/v1/merchant/orders/${ord.order_id}`, { method: 'GET' }],
      [`/v1/merchant/orders/${ord.order_id}/cancel`, { method: 'POST' }],
      [`/v1/merchant/orders/${ord.order_id}/confirm-review`, { method: 'POST' }],
      [`/v1/merchant/orders/${ord.order_id}/escalate-review`, { method: 'POST' }],
      [`/v1/merchant/inbound/${unmRow?.id ?? ''}/raw`, { method: 'GET' }],
      [`/v1/merchant/inbound/${unmRow?.id ?? ''}/replay`, { method: 'POST' }],
      [
        `/v1/merchant/unmatched/${unmRow?.id ?? ''}/confirm`,
        { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ order_id: ord.order_id }) },
      ],
      [
        `/v1/merchant/unmatched/${unmRow?.id ?? ''}/ignore`,
        { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reason: 'probe' }) },
      ],
      [
        `/v1/merchant/cards/${shopA.cardId}`,
        { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: 'inactive' }) },
      ],
      [`/v1/merchant/cards/${shopA.cardId}`, { method: 'DELETE' }],
      [`/v1/merchant/devices/${shopA.deviceId}/disable`, { method: 'POST' }],
      [`/v1/merchant/devices/${shopA.deviceId}/re-pair`, { method: 'POST' }],
      [`/v1/merchant/devices/${shopA.deviceId}/diagnostics`, { method: 'GET' }],
      [`/v1/merchant/webhooks/endpoints/${ep.id}`, { method: 'DELETE' }],
      [`/v1/merchant/webhooks/deliveries/${testEvt.delivery_ids[0] ?? ''}/replay`, { method: 'POST' }],
      [`/v1/merchant/webhooks/events/${testEvt.event_id}/replay`, { method: 'POST' }],
      [`/v1/merchant/orders?merchant_id=${shopA.merchantId}`, { method: 'GET' }],
      [`/v1/merchant/summary?merchant_id=${shopA.merchantId}`, { method: 'GET' }],
      ['/v1/admin/merchants', { method: 'GET' }],
      ['/v1/admin/bank-patterns', { method: 'GET' }],
      ['/v1/admin/app-releases', { method: 'GET' }],
      ['/v1/admin/audit', { method: 'GET' }],
      ['/v1/admin/plans', { method: 'GET' }],
      ['/v1/admin/settlement', { method: 'GET' }],
      ['/v1/admin/sender-proposals', { method: 'GET' }],
    ];

    for (const [reqPath, init] of probes) {
      const headers = new Headers(init.headers);
      headers.set('Authorization', `Bearer ${shopBToken}`);
      const res = await fetch(`${apiUrl}${reqPath}`, { ...init, headers });
      expect([403, 404]).toContain(res.status);
    }

    const listBRes = await apiRequest('/v1/merchant/orders', {
      headers: { Authorization: `Bearer ${shopBToken}` },
    });
    expect(listBRes.status).toBe(200);
    const listB = (await listBRes.json()) as { items: unknown[] };
    expect(listB.items).toHaveLength(0);
    expect(shopBMerchantId).not.toBe(shopA.merchantId);
  });

  it('F2 Brand Profile, Logo Serving, & Signed Return URL (TS + Python SDK)', async () => {
    const brandPatch = await apiRequest('/v1/merchant/brand', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${shopA.token}` },
      body: JSON.stringify({
        accent_color: '#1d4ed8',
        bg_color: '#eff6ff',
        radius: 'full',
        font_scale: 1.1,
        logo_position: 'center',
        instructions_text: 'انتقال فقط با کارت بانکی',
        success_text: 'ممنون از خرید شما',
      }),
    });
    expect(brandPatch.status).toBe(200);

    const pngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
    const fd = new FormData();
    fd.append('logo', new Blob([pngBytes], { type: 'image/png' }), 'logo.png');
    const upRes = await fetch(`${apiUrl}/v1/merchant/brand/logo`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${shopA.token}` },
      body: fd,
    });
    expect(upRes.status).toBe(200);
    const upJson = (await upRes.json()) as { logo_url: string };
    expect(upJson.logo_url).toBe(`/brand/${shopA.merchantId}/logo.png`);

    const logoRes = await fetch(`${apiUrl}${upJson.logo_url}`);
    expect(logoRes.status).toBe(200);
    expect(logoRes.headers.get('content-type')).toContain('image/png');
    expect(logoRes.headers.get('cache-control')).toContain('immutable');
    expect(Buffer.from(await logoRes.arrayBuffer()).equals(pngBytes)).toBe(true);

    const travLogo = await fetch(`${apiUrl}/brand/${shopA.merchantId}/..%2f..%2fetc%2fpasswd`);
    expect(travLogo.status).toBe(404);

    const settingsRes = await apiRequest('/v1/merchant/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${shopA.token}` },
      body: JSON.stringify({
        callback_url: 'https://shop-a.example.ir/return',
        callback_button_text: 'تکمیل سفارش',
        rotate_webhook_secret: true,
      }),
    });
    expect(settingsRes.status).toBe(200);
    const settingsSave = (await settingsRes.json()) as { webhook_secret?: string };
    const webhookSecret = settingsSave.webhook_secret ?? '';
    expect(webhookSecret.startsWith('rwh_')).toBe(true);

    const linkRes = await hmacPost(shopA.apiKeyId, shopA.apiKeySecret, '/v1/payment-links', {
      base_amount_rial: 450_000,
      order_ref: `BRAND-${Date.now()}`,
    });
    expect(linkRes.status).toBe(201);
    const link = (await linkRes.json()) as { id: string; total_amount_rial: number };

    const pubPendingRes = await apiRequest(`/v1/public/payment-links/${link.id}`, {});
    expect(pubPendingRes.status).toBe(200);
    const pubPending = (await pubPendingRes.json()) as PublicPaymentLink;
    expect(pubPending.brand.accent).toBe('#1d4ed8');
    expect(pubPending.brand.logo_url).toBe(`/brand/${shopA.merchantId}/logo.png`);

    const ingRes = await ingestSms(
      shopA,
      `بانک ملی ایران\nانتقال به کارت *2222\nمبلغ: ${link.total_amount_rial} ریال\nمانده: 1000000`,
    );
    expect(ingRes.status).toBe(200);

    const pubPaidRes = await apiRequest(`/v1/public/payment-links/${link.id}`, {});
    const pubPaid = (await pubPaidRes.json()) as PublicPaymentLink;
    expect(pubPaid.status).toBe('paid');
    const signedUrl = pubPaid.signed_callback_url ?? '';
    expect(signedUrl.startsWith('https://shop-a.example.ir/return')).toBe(true);

    const parsedReturn = new URL(signedUrl);
    expect(
      verifyReturnSignature(
        {
          orderRef: parsedReturn.searchParams.get('order_ref') ?? '',
          status: parsedReturn.searchParams.get('status') ?? '',
          totalRial: parsedReturn.searchParams.get('total_rial') ?? '0',
          sig: parsedReturn.searchParams.get('sig') ?? '',
        },
        webhookSecret,
      ),
    ).toBe(true);

    // Cross-verify compiled TS SDK (@resid/sdk) AND Python SDK (resid-sdk)
    const sdkDistUrl = `file:///${path.resolve(process.cwd(), '../..', 'packages', 'sdk-ts', 'dist', 'esm', 'index.js').replace(/\\/g, '/')}`;
    execFileSync(
      'node',
      [
        '--input-type=module',
        '-e',
        `import { verifyReturnSig } from ${JSON.stringify(sdkDistUrl)}; if (!verifyReturnSig(process.argv[1], process.argv[2])) process.exit(1); if (verifyReturnSig(process.argv[1] + '0', process.argv[2])) process.exit(2);`,
        signedUrl,
        webhookSecret,
      ],
      { encoding: 'utf8' },
    );

    const pyRepoRoot = path.resolve(process.cwd(), '../..', 'packages', 'sdk-py', 'src');
    execFileSync(
      'python',
      [
        '-c',
        'import sys; from resid_sdk import verify_return_sig; assert verify_return_sig(sys.argv[1], sys.argv[2]); assert not verify_return_sig(sys.argv[1] + "0", sys.argv[2])',
        signedUrl,
        webhookSecret,
      ],
      { env: { ...process.env, PYTHONPATH: pyRepoRoot }, encoding: 'utf8' },
    );
  });

  it('F3 Plans, Integer Fee/Net, paid_review Flow, Settlement CSV & Sender Proposals', async () => {
    const owner = await getOwnerToken();

    // By default the largest card-to-card payment is confirmed without anyone's approval.
    const largestRes = await hmacPost(shopA.apiKeyId, shopA.apiKeySecret, '/v1/orders', {
      merchant_order_ref: `MAX-${Date.now()}`,
      base_amount_rial: 149_990_000,
    });
    expect(largestRes.status).toBe(201);
    const largest = (await largestRes.json()) as { order_id: string; total_amount_rial: number };
    expect(largest.total_amount_rial).toBeLessThanOrEqual(150_000_000);
    await ingestSms(
      shopA,
      `بانک ملی ایران\nانتقال به کارت *2222\nمبلغ: ${largest.total_amount_rial} ریال\nمانده: 212000000`,
    );
    const [largestOrder] = await drizzle.db.select().from(orders).where(eq(orders.id, largest.order_id));
    expect(largestOrder?.status).toBe('paid');
    const tooLargeRes = await hmacPost(shopA.apiKeyId, shopA.apiKeySecret, '/v1/orders', {
      merchant_order_ref: `OVER-${Date.now()}`,
      base_amount_rial: 150_000_000,
    });
    expect(tooLargeRes.status).toBe(400);

    // A shop owner can still ask for manual approval above a limit.
    await drizzle.db
      .update(plans)
      .set({ autoConfirmLimitRial: 2_000_000n })
      .where(eq(plans.name, 'starter'));
    const linkRes = await hmacPost(shopA.apiKeyId, shopA.apiKeySecret, '/v1/payment-links', {
      base_amount_rial: 3_000_000,
      order_ref: `REV-${Date.now()}`,
    });
    expect(linkRes.status).toBe(201);
    const link = (await linkRes.json()) as { id: string; order_id: string; total_amount_rial: number };

    const expectedMoney = computeOrderFeeRial(BigInt(link.total_amount_rial), '2.0');
    const [orderDb] = await drizzle.db.select().from(orders).where(eq(orders.id, link.order_id));
    expect(orderDb?.feeRial).toBe(expectedMoney.feeRial);
    expect(orderDb?.netRial).toBe(expectedMoney.netRial);

    const beforeLen = capturedWebhooks.length;
    const ing = await ingestSms(
      shopA,
      `بانک ملی ایران\nانتقال به کارت *2222\nمبلغ: ${link.total_amount_rial} ریال\nمانده: 12000000`,
    );
    expect(ing.status).toBe(200);

    const reviewWebhook = await waitFor(() =>
      capturedWebhooks.slice(beforeLen).find((w) => w.parsed.event === 'payment_link.paid_review'),
    );
    expect(reviewWebhook.parsed.event).toBe('payment_link.paid_review');

    const [reviewOrder] = await drizzle.db.select().from(orders).where(eq(orders.id, link.order_id));
    expect(reviewOrder?.status).toBe('paid_review');

    const escRes = await fetch(`${apiUrl}/v1/merchant/orders/${link.order_id}/escalate-review`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${shopA.token}` },
    });
    expect(escRes.status).toBe(200);

    const beforeConfirmLen = capturedWebhooks.length;
    const confirmRes = await fetch(`${apiUrl}/v1/admin/orders/${link.order_id}/confirm-review`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${owner}` },
    });
    expect(confirmRes.status).toBe(200);

    const paidWebhook = await waitFor(() =>
      capturedWebhooks.slice(beforeConfirmLen).find((w) => w.parsed.event === 'payment_link.paid'),
    );
    expect(paidWebhook.parsed.event).toBe('payment_link.paid');

    const settleRes = await apiRequest(`/v1/admin/settlement?merchant_id=${shopA.merchantId}`, {
      headers: { Authorization: `Bearer ${owner}` },
    });
    expect(settleRes.status).toBe(200);
    const settleJson = (await settleRes.json()) as {
      items: Array<{ paid_count: number; gross_rial: number; fee_rial: number; net_rial: number }>;
    };
    const row = settleJson.items[0];
    expect(row?.paid_count).toBeGreaterThanOrEqual(2);
    expect(row ? row.gross_rial - row.fee_rial : -1).toBe(row?.net_rial ?? -2);

    const settleCsv = await fetch(`${apiUrl}/v1/admin/settlement?merchant_id=${shopA.merchantId}&export=csv`, {
      headers: { Authorization: `Bearer ${owner}` },
    });
    expect(settleCsv.status).toBe(200);
    expect(await settleCsv.text()).toContain('gross_rial');

    const [bizPlan] = await drizzle.db.select().from(plans).where(eq(plans.name, 'business'));
    expect(bizPlan).toBeDefined();
    if (!bizPlan) return;
    const planRes = await fetch(`${apiUrl}/v1/admin/merchants/${shopA.merchantId}/plan`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${owner}` },
      body: JSON.stringify({ plan_id: bizPlan.id }),
    });
    expect(planRes.status).toBe(200);

    const bizOrdRes = await hmacPost(shopA.apiKeyId, shopA.apiKeySecret, '/v1/orders', {
      merchant_order_ref: `BIZ-${Date.now()}`,
      base_amount_rial: 200_000,
    });
    expect(bizOrdRes.status).toBe(201);
    const bizOrd = (await bizOrdRes.json()) as { order_id: string; total_amount_rial: number };
    const [bizRow] = await drizzle.db.select().from(orders).where(eq(orders.id, bizOrd.order_id));
    expect(bizRow?.feeRial).toBe(computeOrderFeeRial(BigInt(bizOrd.total_amount_rial), '1.5').feeRial);

    const propRes = await apiRequest('/v1/merchant/inbound/propose-sender', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${shopA.token}` },
      body: JSON.stringify({ bank_code: 'melli', sender: 'BankMelliNew7', note: 'New shortcode' }),
    });
    expect(propRes.status).toBe(201);
    const propJson = (await propRes.json()) as { id: string };
    const reviewProp = await fetch(`${apiUrl}/v1/admin/sender-proposals/${propJson.id}/review`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${owner}` },
      body: JSON.stringify({ action: 'approve', note: 'Verified short code' }),
    });
    expect(reviewProp.status).toBe(200);
  });

  it('F4 Public APK Distribution (/dl/latest.json, /dl/latest.apk, /dl/:ver/resid.apk & traversal 404)', async () => {
    const owner = await getOwnerToken();
    const apkBytes = Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), crypto.randomBytes(128)]);
    const expectedSha = crypto.createHash('sha256').update(apkBytes).digest('hex');

    const fd = new FormData();
    fd.append('version_code', '12');
    fd.append('version_name', '1.2.3');
    fd.append('min_supported_version_code', '1');
    fd.append('notes', 'Phase 7 integration release');
    fd.append('apk', new Blob([apkBytes], { type: 'application/vnd.android.package-archive' }), 'resid-release.apk');

    const pubRes = await fetch(`${apiUrl}/v1/admin/app-releases`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${owner}` },
      body: fd,
    });
    expect(pubRes.status).toBe(201);

    const metaRes = await apiRequest('/dl/latest.json', {});
    expect(metaRes.status).toBe(200);
    const meta = (await metaRes.json()) as { version_code: number; sha256: string };
    expect(meta.version_code).toBe(12);
    expect(meta.sha256).toBe(expectedSha);

    const redirRes = await fetch(`${apiUrl}/dl/latest.apk`, { redirect: 'manual' });
    expect(redirRes.status).toBe(302);
    expect(redirRes.headers.get('location')).toBe('/dl/1.2.3/resid.apk');

    const binRes = await fetch(`${apiUrl}/dl/1.2.3/resid.apk`);
    expect(binRes.status).toBe(200);
    expect(binRes.headers.get('content-type')).toBe('application/vnd.android.package-archive');
    expect(binRes.headers.get('x-apk-sha256')).toBe(expectedSha);
    expect(Buffer.from(await binRes.arrayBuffer()).equals(apkBytes)).toBe(true);

    const travRes = await fetch(`${apiUrl}/dl/..%2f..%2fetc%2fpasswd`);
    expect(travRes.status).toBe(404);
  });
});
