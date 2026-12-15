import crypto from 'node:crypto';

export type PaymentLinkStatus = 'pending' | 'paid' | 'expired' | 'cancelled';

export interface ResidClientOptions {
  apiId: string;
  apiSecret: string;
  baseUrl?: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

export interface CreateLinkParams {
  baseAmountRial: number;
  orderRef?: string;
  callbackUrl?: string;
  customerRef?: string;
  metadata?: Record<string, unknown>;
  ttlSeconds?: number;
  cardId?: string;
  idempotencyKey?: string;
}

export interface CreateLinkResult {
  id: string;
  url: string;
  order_id: string;
  order_ref: string;
  base_amount_rial: number;
  total_amount_rial: number;
  code: number;
  expires_at: string;
  card_number_masked: string;
}

export interface PaymentLinkStatusResult {
  id: string;
  status: PaymentLinkStatus;
  paid_at: string | null;
  expires_at: string;
  total_rial: number;
  order_ref: string;
  inbound_source: 'sms' | 'notification' | 'manual' | null;
}

export interface PollStatusOptions {
  after?: string;
  timeoutMs?: number;
  signal?: AbortSignal;
}

export interface WebhookEventEnvelope {
  id: string;
  event: string;
  created_at: string;
  data: {
    payment_link_id: string | null;
    order_ref: string | null;
    total_rial: number;
    status: string;
    paid_at?: string | null;
    inbound_source?: string | null;
  };
}

export interface VerifyWebhookOptions {
  toleranceSeconds?: number;
  nowSeconds?: number;
}

export class ResidApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'ResidApiError';
  }
}

/**
 * Computes lowercase hex HMAC-SHA256 using Node crypto (RFC 4231 compatible).
 */
export function computeHmacSha256Hex(message: string | Buffer, secret: string | Buffer): string {
  return crypto.createHmac('sha256', secret).update(message).digest('hex');
}

/** Generates a unique, unguessable per-request nonce for merchant replay protection. */
export function generateRequestNonce(): string {
  return crypto.randomUUID();
}

/**
 * Constant-time hex/string comparison on equal-length UTF-8 buffers.
 */
export function constantTimeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length === 0 || bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

export interface ReturnSigParams {
  order_ref?: string | null;
  orderRef?: string | null;
  status?: string | null;
  total_rial?: number | string | null;
  totalRial?: number | string | null;
  sig?: string | null;
}

/**
 * Appends signed checkout return query params (?order_ref=&status=&total_rial=&sig=)
 * using HMAC-SHA256 with the merchant's webhook secret.
 */
export function buildReturnUrl(
  callbackUrl: string,
  params: { orderRef: string; status: string; totalRial: number | string },
  webhookSecret: string,
): string {
  const url = new URL(callbackUrl);
  const totalStr = String(params.totalRial);
  const canonical = `order_ref=${params.orderRef}&status=${params.status}&total_rial=${totalStr}`;
  const sig = computeHmacSha256Hex(canonical, webhookSecret);
  url.searchParams.set('order_ref', params.orderRef);
  url.searchParams.set('status', params.status);
  url.searchParams.set('total_rial', totalStr);
  url.searchParams.set('sig', sig);
  return url.toString();
}

/**
 * Verifies the HMAC-SHA256 `sig` query parameter on a buyer return callback URL or params object.
 */
export function verifyReturnSig(input: string | URL | ReturnSigParams, webhookSecret: string): boolean {
  if (!webhookSecret) return false;
  let orderRef = '';
  let status = '';
  let totalRial = '';
  let sig = '';

  if (typeof input === 'string' || input instanceof URL) {
    const url = typeof input === 'string' ? new URL(input, 'https://resid.local') : input;
    orderRef = url.searchParams.get('order_ref') ?? '';
    status = url.searchParams.get('status') ?? '';
    totalRial = url.searchParams.get('total_rial') ?? '';
    sig = url.searchParams.get('sig') ?? '';
  } else {
    orderRef = input.order_ref ?? input.orderRef ?? '';
    status = input.status ?? '';
    totalRial = String(input.total_rial ?? input.totalRial ?? '');
    sig = input.sig ?? '';
  }

  if (!orderRef || !status || !totalRial || !sig) return false;
  const canonical = `order_ref=${orderRef}&status=${status}&total_rial=${totalRial}`;
  const expected = computeHmacSha256Hex(canonical, webhookSecret);
  return constantTimeEqual(sig.trim().toLowerCase(), expected.toLowerCase());
}

function readHeaderCaseInsensitive(
  headers: Record<string, string | string[] | undefined>,
  name: string,
): string | undefined {
  const target = name.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === target) {
      return Array.isArray(v) ? v[0] : v;
    }
  }
  return undefined;
}

/**
 * Verifies signed Resid outbox webhook requests:
 *   HMAC-SHA256(`${timestamp}.${rawBody}`, secret)
 * against header `X-Resid-Signature: sha256=<hex>` within the replay window (default 300s).
 */
export function verifyWebhookSignature(
  rawBody: string | Buffer,
  headers: Record<string, string | string[] | undefined>,
  secret: string,
  options: VerifyWebhookOptions = {},
): boolean {
  if (!secret) return false;
  const sigHeader = readHeaderCaseInsensitive(headers, 'x-resid-signature')?.trim();
  const tsHeader = readHeaderCaseInsensitive(headers, 'x-resid-timestamp')?.trim();
  if (!sigHeader || !tsHeader || !/^\d+$/.test(tsHeader)) {
    return false;
  }

  const timestampSec = Number(tsHeader);
  const nowSec = options.nowSeconds ?? Math.floor(Date.now() / 1000);
  const tolerance = options.toleranceSeconds ?? 300;
  if (!Number.isFinite(timestampSec) || Math.abs(nowSec - timestampSec) > tolerance) {
    return false;
  }

  const bodyStr = Buffer.isBuffer(rawBody) ? rawBody.toString('utf8') : rawBody;
  const expected = `sha256=${computeHmacSha256Hex(`${tsHeader}.${bodyStr}`, secret)}`;
  return constantTimeEqual(expected, sigHeader.toLowerCase());
}

/**
 * Verifies Telegram Mini App `window.Telegram.WebApp.initData` per Telegram WebApp specification.
 */
export function verifyTelegramWebAppData(
  initData: string,
  botToken: string,
  maxAgeSeconds = 86_400,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): { ok: boolean; params: Record<string, string> } {
  if (!initData || !botToken) return { ok: false, params: {} };
  const sp = new URLSearchParams(initData);
  const presentedHash = sp.get('hash')?.toLowerCase();
  if (!presentedHash) return { ok: false, params: {} };

  const pairs: Array<[string, string]> = [];
  const parsed: Record<string, string> = {};
  for (const [key, val] of sp.entries()) {
    parsed[key] = val;
    if (key !== 'hash') {
      pairs.push([key, val]);
    }
  }

  if (maxAgeSeconds > 0 && parsed.auth_date) {
    const authDate = Number(parsed.auth_date);
    if (!Number.isFinite(authDate) || nowSeconds - authDate > maxAgeSeconds) {
      return { ok: false, params: {} };
    }
  }

  pairs.sort(([a], [b]) => a.localeCompare(b));
  const dataCheckString = pairs.map(([k, v]) => `${k}=${v}`).join('\n');
  const secretKey = crypto.createHmac('sha256', 'WebAppData').update(botToken, 'utf8').digest();
  const expectedHash = computeHmacSha256Hex(dataCheckString, secretKey);

  return {
    ok: constantTimeEqual(expectedHash, presentedHash),
    params: parsed,
  };
}

export class ResidClient {
  private readonly baseUrl: string;
  private readonly fetchFn: typeof fetch;
  private readonly timeoutMs: number;

  constructor(private readonly options: ResidClientOptions) {
    this.baseUrl = (options.baseUrl ?? 'https://api.resid.ir').replace(/\/+$/, '');
    this.fetchFn = options.fetchImpl ?? globalThis.fetch;
    this.timeoutMs = options.timeoutMs ?? 15_000;
  }

  private signMerchantRequest(rawBody: string, timestamp: string): string {
    return computeHmacSha256Hex(`${rawBody}${timestamp}`, this.options.apiSecret);
  }

  private async request<T>(
    method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
    path: string,
    bodyObj?: unknown,
    extraHeaders?: Record<string, string>,
  ): Promise<T> {
    const rawBody = bodyObj !== undefined ? JSON.stringify(bodyObj) : '';
    const timestamp = String(Math.floor(Date.now() / 1000));
    const signature = this.signMerchantRequest(rawBody, timestamp);
    // Unique per-request nonce enables server-side replay protection without changing the
    // signature scheme. A captured request can no longer be re-sent within the replay window.
    const nonce = generateRequestNonce();

    const res = await this.fetchFn(`${this.baseUrl}${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        'X-Api-Id': this.options.apiId,
        'X-Timestamp': timestamp,
        'X-Signature': signature,
        'X-Nonce': nonce,
        ...extraHeaders,
      },
      ...(bodyObj !== undefined ? { body: rawBody } : {}),
      signal: AbortSignal.timeout(this.timeoutMs),
    });

    if (!res.ok) {
      let code = 'API_ERROR';
      let message = `HTTP ${res.status}`;
      let details: unknown;
      try {
        const errJson = (await res.json()) as { code?: string; detail?: string; title?: string };
        code = errJson.code ?? code;
        message = errJson.detail ?? errJson.title ?? message;
        details = errJson;
      } catch {
        // non-JSON error body
      }
      throw new ResidApiError(res.status, code, message, details);
    }

    if (res.status === 204) {
      return undefined as T;
    }
    return (await res.json()) as T;
  }

  async createLink(input: CreateLinkParams): Promise<CreateLinkResult> {
    return this.request<CreateLinkResult>(
      'POST',
      '/v1/payment-links',
      {
        base_amount_rial: input.baseAmountRial,
        ...(input.orderRef ? { order_ref: input.orderRef } : {}),
        ...(input.callbackUrl ? { callback_url: input.callbackUrl } : {}),
        ...(input.customerRef ? { customer_ref: input.customerRef } : {}),
        ...(input.metadata ? { metadata: input.metadata } : {}),
        ...(input.ttlSeconds ? { ttl_seconds: input.ttlSeconds } : {}),
        ...(input.cardId ? { card_id: input.cardId } : {}),
      },
      input.idempotencyKey ? { 'X-Idempotency-Key': input.idempotencyKey } : undefined,
    );
  }

  async getStatus(paymentLinkId: string): Promise<PaymentLinkStatusResult> {
    return this.request<PaymentLinkStatusResult>(
      'GET',
      `/v1/payment-links/${encodeURIComponent(paymentLinkId)}/status`,
    );
  }

  async pollStatus(
    paymentLinkId: string,
    opts: PollStatusOptions = {},
  ): Promise<PaymentLinkStatusResult> {
    const deadline = Date.now() + (opts.timeoutMs ?? 25_000);
    let cursor = opts.after;

    while (Date.now() < deadline && !opts.signal?.aborted) {
      const remaining = Math.max(200, Math.min(25_000, deadline - Date.now()));
      const qs = new URLSearchParams({ wait_ms: String(remaining) });
      if (cursor) qs.set('after', cursor);

      const res = await this.fetchFn(
        `${this.baseUrl}/v1/public/payment-links/${encodeURIComponent(paymentLinkId)}/poll?${qs.toString()}`,
        { ...(opts.signal ? { signal: opts.signal } : {}) },
      );

      if (res.status === 200) {
        const data = (await res.json()) as {
          status: PaymentLinkStatus;
          paid_at: string | null;
          expires_at: string;
          updated_at?: string;
          total_rial: number;
          inbound_source: 'sms' | 'notification' | 'manual' | null;
        };
        if (data.updated_at) cursor = data.updated_at;
        if (data.status !== 'pending') {
          return {
            id: paymentLinkId,
            status: data.status,
            paid_at: data.paid_at,
            expires_at: data.expires_at,
            total_rial: data.total_rial,
            order_ref: '',
            inbound_source: data.inbound_source,
          };
        }
      }
    }
    return this.getStatus(paymentLinkId);
  }

  async cancelLink(paymentLinkId: string): Promise<{ id: string; status: 'cancelled'; cancelled_at: string }> {
    return this.request('POST', `/v1/payment-links/${encodeURIComponent(paymentLinkId)}/cancel`, {});
  }

  async createWebhookEndpoint(input: {
    url: string;
    events?: string[];
    description?: string;
  }): Promise<{ id: string; url: string; secret: string; events: string[]; active: boolean }> {
    return this.request('POST', '/v1/webhooks', input);
  }

  async listEvents(params?: { paymentLinkId?: string; event?: string; page?: number; limit?: number }) {
    const qs = new URLSearchParams();
    if (params?.paymentLinkId) qs.set('payment_link_id', params.paymentLinkId);
    if (params?.event) qs.set('event', params.event);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return this.request<{ items: WebhookEventEnvelope[]; total: number }>('GET', `/v1/events${suffix}`);
  }

  async replayEvent(eventId: string) {
    return this.request<{ ok: boolean; event_id: string; delivery_ids: string[] }>(
      'POST',
      `/v1/events/${encodeURIComponent(eventId)}/replay`,
      {},
    );
  }
}
