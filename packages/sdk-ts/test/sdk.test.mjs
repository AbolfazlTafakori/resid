import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import test from 'node:test';
import {
  buildReturnUrl,
  computeHmacSha256Hex,
  constantTimeEqual,
  ResidClient,
  verifyReturnSig,
  verifyTelegramWebAppData,
  verifyWebhookSignature,
} from '../dist/esm/index.js';

const require = createRequire(import.meta.url);

// Official RFC 4231 HMAC-SHA-256 Test Vectors (Section 4.2 - Test Cases 1..4)
test('HMAC-SHA256 implementation matches RFC 4231 Test Cases 1-4', () => {
  // Test Case 1
  assert.equal(
    computeHmacSha256Hex('Hi There', Buffer.from('0b'.repeat(20), 'hex')),
    'b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7',
  );
  // Test Case 2 ("Jefe" / "what do ya want for nothing?")
  assert.equal(
    computeHmacSha256Hex('what do ya want for nothing?', 'Jefe'),
    '5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843',
  );
  // Test Case 3
  assert.equal(
    computeHmacSha256Hex(Buffer.from('dd'.repeat(50), 'hex'), Buffer.from('aa'.repeat(20), 'hex')),
    '773ea91e36800e46854db8ebd09181a72959098b3ef8c122d9635514ced565fe',
  );
  // Test Case 4
  const tc4Key = Buffer.from(
    '0102030405060708090a0b0c0d0e0f10111213141516171819',
    'hex',
  );
  assert.equal(
    computeHmacSha256Hex(Buffer.from('cd'.repeat(50), 'hex'), tc4Key),
    '82558a389a443c0ea4cc819899f2083a85f0faa3e578f8077a2e3ff46729665b',
  );
});

test('constantTimeEqual handles length mismatch without throwing and rejects empty strings', () => {
  assert.equal(constantTimeEqual('abc', 'abc'), true);
  assert.equal(constantTimeEqual('abc', 'abd'), false);
  assert.equal(constantTimeEqual('abc', 'abcd'), false);
  assert.equal(constantTimeEqual('', ''), false);
});

test('verifyWebhookSignature validates timestamp + "." + rawBody within 300s window', () => {
  const secret = 'rwh_sdk_test_secret_12345';
  const rawBody = JSON.stringify({
    id: '00000000-0000-4000-8000-000000000001',
    event: 'payment_link.paid',
    created_at: '2026-12-07T06:00:00.000Z',
    data: { payment_link_id: 'abc12345', total_rial: 10182, status: 'paid' },
  });
  const nowSec = 1796600000;
  const sig = `sha256=${computeHmacSha256Hex(`${nowSec}.${rawBody}`, secret)}`;

  assert.equal(
    verifyWebhookSignature(
      rawBody,
      { 'X-Resid-Signature': sig, 'X-Resid-Timestamp': String(nowSec) },
      secret,
      { nowSeconds: nowSec + 10 },
    ),
    true,
  );
  // Replay outside 300s rejected
  assert.equal(
    verifyWebhookSignature(
      rawBody,
      { 'X-Resid-Signature': sig, 'X-Resid-Timestamp': String(nowSec) },
      secret,
      { nowSeconds: nowSec + 305 },
    ),
    false,
  );
  // Tampered body rejected
  assert.equal(
    verifyWebhookSignature(
      `${rawBody} `,
      { 'X-Resid-Signature': sig, 'X-Resid-Timestamp': String(nowSec) },
      secret,
      { nowSeconds: nowSec },
    ),
    false,
  );
});

test('verifyTelegramWebAppData validates official Telegram WebApp HMAC signing', () => {
  const botToken = '123456:ABC-DEF1234ghIkl-zyx57W2v1u123ew11';
  const authDate = 1796600000;
  const userJson = JSON.stringify({ id: 998877, first_name: 'Ali' });
  const dataCheckString = `auth_date=${authDate}\nquery_id=AAHdF6IQAAAAAN0XohDhrOrc\nuser=${userJson}`;
  const secretKey = crypto.createHmac('sha256', 'WebAppData').update(botToken, 'utf8').digest();
  const hash = computeHmacSha256Hex(dataCheckString, secretKey);

  const initData = new URLSearchParams({
    query_id: 'AAHdF6IQAAAAAN0XohDhrOrc',
    user: userJson,
    auth_date: String(authDate),
    hash,
  }).toString();

  const res = verifyTelegramWebAppData(initData, botToken, 3600, authDate + 120);
  assert.equal(res.ok, true);
  assert.equal(res.params.query_id, 'AAHdF6IQAAAAAN0XohDhrOrc');

  const tampered = initData.replace('998877', '998878');
  assert.equal(verifyTelegramWebAppData(tampered, botToken, 3600, authDate + 120).ok, false);
});

test('ResidClient creates/polls/cancels links using merchant HMAC headers and CJS entry works', async () => {
  const cjsMod = require('../dist/cjs/index.cjs');
  assert.equal(typeof cjsMod.ResidClient, 'function');
  assert.equal(typeof cjsMod.verifyWebhookSignature, 'function');

  const capturedCalls = [];
  const mockFetch = async (url, init) => {
    capturedCalls.push({ url: String(url), init });
    const urlStr = String(url);
    if (urlStr.endsWith('/v1/payment-links') && init.method === 'POST') {
      return new Response(
        JSON.stringify({
          id: 'K9vP2mNxQ8rT4wYb7cJd3fGh',
          url: 'https://pay.resid.ir/p/K9vP2mNxQ8rT4wYb7cJd3fGh',
          order_id: '00000000-0000-4000-8000-000000000001',
          order_ref: 'BOT-1',
          base_amount_rial: 10000,
          total_amount_rial: 10182,
          code: 182,
          expires_at: '2026-12-07T06:15:00.000Z',
          card_number_masked: '6037-99**-****-1234',
        }),
        { status: 201 },
      );
    }
    if (urlStr.includes('/public/payment-links/') && urlStr.includes('/poll')) {
      return new Response(
        JSON.stringify({
          changed: true,
          status: 'paid',
          paid_at: '2026-12-07T06:01:00.000Z',
          expires_at: '2026-12-07T06:15:00.000Z',
          total_rial: 10182,
          inbound_source: 'sms',
        }),
        { status: 200 },
      );
    }
    return new Response(JSON.stringify({ id: 'K9vP2mNxQ8rT4wYb7cJd3fGh', status: 'cancelled', cancelled_at: '2026-12-07T06:02:00.000Z' }), { status: 200 });
  };

  const resid = new ResidClient({
    apiId: 'rk_demo_001',
    apiSecret: 'rsk_demo_secret',
    baseUrl: 'https://api.resid.ir',
    fetchImpl: mockFetch,
  });

  const link = await resid.createLink({ baseAmountRial: 10000, orderRef: 'BOT-1' });
  assert.equal(link.id, 'K9vP2mNxQ8rT4wYb7cJd3fGh');
  assert.ok(capturedCalls[0].init.headers['X-Signature']);

  const polled = await resid.pollStatus(link.id, { timeoutMs: 2000 });
  assert.equal(polled.status, 'paid');

  const cancelled = await resid.cancelLink(link.id);
  assert.equal(cancelled.status, 'cancelled');
});

test('buildReturnUrl and verifyReturnSig produce & validate signed callback query strings', () => {
  const secret = 'rwh_return_test_secret_12345';
  const signedUrl = buildReturnUrl(
    'https://shop.ir/callback?foo=1',
    { orderRef: 'ORD-9001', status: 'paid', totalRial: 150045 },
    secret,
  );
  const parsed = new URL(signedUrl);
  assert.equal(parsed.searchParams.get('foo'), '1');
  assert.equal(parsed.searchParams.get('order_ref'), 'ORD-9001');
  assert.equal(parsed.searchParams.get('status'), 'paid');
  assert.equal(parsed.searchParams.get('total_rial'), '150045');
  assert.equal(verifyReturnSig(signedUrl, secret), true);
  assert.equal(
    verifyReturnSig(
      {
        order_ref: 'ORD-9001',
        status: 'paid',
        total_rial: 150045,
        sig: parsed.searchParams.get('sig'),
      },
      secret,
    ),
    true,
  );
  assert.equal(verifyReturnSig(signedUrl.replace('150045', '150046'), secret), false);
  assert.equal(verifyReturnSig(signedUrl, 'wrong_secret'), false);
});
