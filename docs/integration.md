# Resid — Developer Integration Guide

Accept automated Iranian **card-to-card** payments in Telegram bots, websites, and mobile apps in under 5 minutes—without scraping receipts or waiting for manual operator checks.

---

## 1. 3-Step Quickstart

1. **Obtain API Credentials**: In Resid Admin -> **Merchants -> API Keys**, create a key (`X-Api-Id` + one-time `X-Api-Secret`), then register a webhook endpoint under **Webhooks** (`POST /v1/webhooks`).
2. **Create a Payment Link**:
   ```bash
   POST /v1/payment-links
   { "base_amount_rial": 1500000, "order_ref": "BOT-8812", "ttl_seconds": 900 }
   ```
   The API reserves a unique odd Rial total (e.g., `1,500,182` Rial) and returns:
   ```json
   {
     "id": "K9vP2mNxQ8rT4wYb7cJd3fGh",
     "url": "https://pay.yourdomain.ir/p/K9vP2mNxQ8rT4wYb7cJd3fGh",
     "order_id": "...",
     "order_ref": "BOT-8812",
     "total_amount_rial": 1500182,
     "code": 182,
     "expires_at": "2026-12-07T06:30:00.000Z"
   }
   ```
   Send `link.url` directly to the customer (e.g., as a Telegram inline URL button).
3. **Confirm Settlement via Webhook (Recommended) or Long-Poll**:
   When the bank SMS/notification arrives at the merchant's phone, Resid automatically matches the exact Rial amount, marks the link `paid`, and sends a signed `POST` request with `event = "payment_link.paid"`. Bots that do not expose a public HTTPS endpoint can poll `GET /v1/payment-links/:id/status` or long-poll via the SDK `pollStatus()`.

---

## 2. Outbox Events & Signed Webhook Format

Every state transition (`payment_link.created`, `payment_link.viewed`, `payment_link.paid`, `payment_link.paid_review`, `payment_link.expired`, `payment_link.cancelled`, `payment_link.unmatched`, `payment_link.manual_confirmed`, `webhook.test`) is written to the `events` transactional outbox table inside the same PostgreSQL transaction as the state mutation. A `payment_link.cancelled` event also carries `cancelled_by`: `customer` when the payer cancelled on the checkout page, otherwise `merchant`.

`payment_link.paid` can arrive after `payment_link.expired` for the same link: the customer paid in time but the bank message was relayed late, or an operator confirmed the expired order by hand. Accept the paid event in that case.

- **`payment_link.paid_review`**: Emitted when a matched payment exceeds the merchant's plan `auto_confirm_limit_rial` (or merchant `max_auto_confirm_rial`). The checkout page displays a manual-review screen and holds `signed_callback_url` until confirmed by the merchant (via `/panel/orders` or `/panel/unmatched`) or platform owner (which then emits `payment_link.paid`).
- **Merchant Branding & Plans**: Payment links automatically return `brand` (`accent`, `bg`, `radius`, `font_scale`, `logo_url` served from `/brand/<merchant_id>/logo.<ext>`, `instructions_text`, `success_text`, `show_powered_by`, `support_url`) configured in the Merchant Panel (`/panel/brand`). Fee calculation (`fee_rial`, `net_rial`) is reporting-only integer Rial math on the active plan (`starter` / `business` / `enterprise`).

### Canonical Envelope
```json
{
  "id": "b6b8e0d8-31a8-4b75-9a22-6e9e4c53f901",
  "event": "payment_link.paid",
  "created_at": "2026-12-07T06:12:44.120Z",
  "data": {
    "payment_link_id": "K9vP2mNxQ8rT4wYb7cJd3fGh",
    "order_ref": "BOT-8812",
    "total_rial": 1500182,
    "status": "paid",
    "paid_at": "2026-12-07T06:12:44.120Z",
    "inbound_source": "sms"
  }
}
```

### Headers & Signature Verification (**RFC 4231 HMAC-SHA-256**)
- `X-Resid-Signature`: `sha256=<lowercase_hex>`
- `X-Resid-Timestamp`: Unix epoch seconds string
- `X-Resid-Event`: Event name (e.g. `payment_link.paid`)
- `X-Resid-Event-Id`: Unique event UUID (use for **idempotency deduplication**)
- `X-Resid-Delivery-Id`: Delivery attempt record UUID

Signed string formula:
```text
`${X-Resid-Timestamp}.${rawBody}`
```
Reject timestamps more than **300 seconds** from current server UTC time, and compare signatures using constant-time equality on equal-length buffers.

### Delivery Guarantees, Retry Schedule & Idempotency
- **At-Least-Once Semantics**: Always record processed `event.id` values in your database/Redis and ignore duplicates cleanly with HTTP `200`.
- **Idempotent Link Creation**: Pass `X-Idempotency-Key` when calling `POST /v1/payment-links` to guarantee network retries return the same reserved link and unique amount.
- **Retry Backoff**: `1m`, `5m`, `30m`, `2h`, `12h`, `24h` (**6 attempts**), then transitioned to `failed` (dead-letter) for manual inspection/replay via Admin `/webhooks` or `POST /v1/events/:id/replay`.
- *(Note on Direct Orders vs Payment Links: Legacy `POST /v1/orders` webhooks retain `${rawBody}${timestamp}` signing for Phase 2–4 backward compatibility, while all `events` outbox webhooks use `${timestamp}.${rawBody}` as verified in the TypeScript and Python SDKs.)*

---

## 3. Webhook Verification Cookbook

### Node.js / Express (TypeScript SDK)
```ts
import express from 'express';
import { verifyWebhookSignature } from '@resid/sdk';

const app = express();
app.post('/webhooks/resid', express.raw({ type: 'application/json' }), (req, res) => {
  if (!verifyWebhookSignature(req.body, req.headers, process.env.RESID_WEBHOOK_SECRET!)) {
    return res.sendStatus(401);
  }
  const event = JSON.parse(req.body.toString('utf8'));
  // Dedupe using event.id before fulfilling order
  return res.sendStatus(200);
});
```

### Python / FastAPI (Python SDK)
```python
from fastapi import FastAPI, Request, HTTPException
from resid_sdk import verify_webhook_signature
import os

app = FastAPI()

@app.post("/webhooks/resid")
async def resid_webhook(request: Request):
    raw_body = await request.body()
    if not verify_webhook_signature(raw_body, request.headers, os.environ["RESID_WEBHOOK_SECRET"]):
        raise HTTPException(status_code=401, detail="Invalid signature")
    payload = await request.json()
    # Dedupe using payload["id"]
    return {"ok": True}
```

### Plain PHP 8+
```php
<?php
$rawBody = file_get_contents('php://input');
$sig = $_SERVER['HTTP_X_RESID_SIGNATURE'] ?? '';
$ts = $_SERVER['HTTP_X_RESID_TIMESTAMP'] ?? '';
$secret = getenv('RESID_WEBHOOK_SECRET');

if (!ctype_digit($ts) || abs(time() - (int)$ts) > 300) {
    http_response_code(401); exit;
}
$expected = 'sha256=' . hash_hmac('sha256', $ts . '.' . $rawBody, $secret);
if (!hash_equals($expected, strtolower(trim($sig)))) {
    http_response_code(401); exit;
}
$event = json_decode($rawBody, true);
http_response_code(200);
```

### Laravel Controller
```php
public function handle(Request $request)
{
    $ts = (string) $request->header('X-Resid-Timestamp');
    $sig = strtolower(trim((string) $request->header('X-Resid-Signature')));
    if (!ctype_digit($ts) || abs(now()->timestamp - (int) $ts) > 300) {
        abort(401);
    }
    $expected = 'sha256=' . hash_hmac('sha256', $ts . '.' . $request->getContent(), config('services.resid.webhook_secret'));
    if (!hash_equals($expected, $sig)) {
        abort(401);
    }
    $event = $request->json()->all();
    // Deduplicate on $event['id']
    return response()->json(['received' => true]);
}
```

### WordPress / WooCommerce REST Callback
```php
add_action('rest_api_init', function () {
    register_rest_route('resid/v1', '/webhook', [
        'methods'  => 'POST',
        'permission_callback' => '__return_true',
        'callback' => function (WP_REST_Request $req) {
            $raw = $req->get_body();
            $ts  = (string) $req->get_header('x-resid-timestamp');
            $sig = strtolower(trim((string) $req->get_header('x-resid-signature')));
            $expected = 'sha256=' . hash_hmac('sha256', $ts . '.' . $raw, RESID_WEBHOOK_SECRET);
            if (!ctype_digit($ts) || abs(time() - (int)$ts) > 300 || !hash_equals($expected, $sig)) {
                return new WP_REST_Response(['error' => 'invalid_signature'], 401);
            }
            $data = json_decode($raw, true);
            if (($data['event'] ?? '') === 'payment_link.paid') {
                // Match $data['data']['order_ref'] to WooCommerce order ID and mark processing/completed
            }
            return new WP_REST_Response(['ok' => true], 200);
        },
    ]);
});
```

---

## 3b. Signed Return Callback Verification (`signed_callback_url`)

When a payment reaches `paid` and the merchant has configured a `callback_url`, `GET /v1/public/payment-links/:id` and `/status` include `signed_callback_url` with signed query parameters:

`?order_ref=<ref>&status=<status>&total_rial=<int>&sig=<hmac_sha256_hex>`

Canonical payload signed with the merchant's **webhook secret**:
`order_ref=${order_ref}&status=${status}&total_rial=${total_rial}`

- **TypeScript (`@resid/sdk`)**: `buildReturnUrl(callbackUrl, { orderRef, status, totalRial }, webhookSecret)` & `verifyReturnSig(fullUrlOrParams, webhookSecret)`
- **Python (`resid-sdk`)**: `build_return_url(...)` & `verify_return_sig(full_url_or_params, webhook_secret)`
- **PHP 8+**:
  ```php
  $payload = "order_ref=" . ($_GET['order_ref'] ?? '') . "&status=" . ($_GET['status'] ?? '') . "&total_rial=" . ($_GET['total_rial'] ?? '');
  $valid = hash_equals(hash_hmac('sha256', $payload, $webhookSecret), strtolower((string)($_GET['sig'] ?? '')));
  ```

Always fulfill goods/credits only after verifying webhook `payment_link.paid` or server-side `GET /v1/payment-links/:id/status` (`status === "paid"`).

See also the Persian merchant onboarding guide: [`docs/merchant-guide.md`](./merchant-guide.md).

---

## 4. Telegram WebView & Anti-Phishing Framing Rules

- The Checkout app (`/p/<id>`) enforces strict anti-clickjacking headers (`X-Frame-Options: DENY` and `Content-Security-Policy: frame-ancestors 'none'`) so phishing sites cannot embed destination card numbers inside hidden `<iframe>` overlays.
- **Telegram In-App Browser compatibility**: Telegram opens inline URL buttons as a top-level full-page WebView (`Telegram Android` / `iOS` WebView), NOT an `<iframe>`. Therefore `frame-ancestors 'none'` never blocks Telegram WebView! Avoid opening `/p/<id>` inside an `<iframe>` or Mini App frame if your integration requires `frame-ancestors 'none'`.

---

## 5. Sandbox & Local Testing

1. **Admin UI Simulation (`ALLOW_SIMULATE_PAYMENT=true`)**:
   Enable `ALLOW_SIMULATE_PAYMENT=true` in staging/dev API environment (always `false` in production). Inside Admin -> **Payment Links -> Detail**, clicking **شبیه‌سازی پرداخت** injects a matching synthetic SMS through `IngestService`, creating real dedupe/inbound rows, `payment_link.paid` outbox events, and real signed webhooks — logged in `audit_log`.
2. **CLI Bank SMS Simulation**:
   Run [`scripts/simulate-sms.ps1`](../scripts/simulate-sms.ps1) to reserve and match a payment end-to-end against local Docker Postgres + Redis.

---

## 6. Error Codes Reference (`application/problem+json`)

| HTTP | `code` | Meaning |
| :--- | :--- | :--- |
| `401` | `UNAUTHORIZED` | Invalid HMAC signature, stale timestamp (> 300s), replayed nonce, or expired key |
| `403` | `SIMULATE_PAYMENT_DISABLED` | `POST /v1/admin/payment-links/:id/simulate` called when `ALLOW_SIMULATE_PAYMENT != true` |
| `404` | `PAYMENT_LINK_NOT_FOUND` | Unknown link `public_id` or wrong merchant scope |
| `409` | `AMOUNT_RANGE_EXHAUSTED` | All unique codes `[1..codeMax]` currently active/cooling for base amount + card |
| `409` | `PAYMENT_LINK_NOT_PENDING` | Cancel or simulate attempted on a non-pending link |
| `429` | `RATE_LIMITED` | IP or API key token bucket exhausted; check `Retry-After` header |

---

## 7. FAQ: Card Holder Names in Iranian Bank SMS & Checkout

- **Why do some bank SMS messages omit sender/receiver names?** Several Iranian bank gateways truncate sender PII or card-holder names inside Shaparak/SMS templates (`واریز به کارت *۱۲۳۴ مبلغ ...`), leaving only amount and last-4 digits. Resid never relies on card-holder string matching — matching uses deterministic `(merchant_id, card_id, total_amount_rial, time_window)` plus card last-4 disambiguation.
- **Card holder on the checkout page (`exposeCardHolder`)**: `GET /v1/public/payment-links/:id` returns `card_holder_name` while the link is pending, so payers can compare it with the name their bank app shows. A merchant can turn it off with **"نمایش نام دارنده کارت"** in Settings; it is `null` then, and always once the link is closed.

---

## 8. API Reference & Postman Collection

- Interactive Checkout Docs route: `/docs` on `pay.<domain>`
- Static Zero-CDN HTML Reference: `/api-reference.html` on `pay.<domain>`
- Raw OpenAPI 3 Schema: `packages/shared/openapi.json` (and `/openapi.json` on `checkout`)
- Runnable Postman Collection (auto-signs HMAC headers): [`docs/resid.postman_collection.json`](./resid.postman_collection.json)
