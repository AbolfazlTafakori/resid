# Resid (رسید) — Card-to-Card Payment Confirmation Gateway

Automated card-to-card payment confirmation gateway for Iran built as a strict TypeScript + Kotlin monorepo.

## One-Command Server Install (Ubuntu / Debian / RHEL / Fedora)

Repository: `https://github.com/AbolfazlTafakori/resid` (`PRIVATE`)

If the repository is public, run directly:

```bash
bash <(curl -fsSL https://raw.githubusercontent.com/AbolfazlTafakori/resid/main/install.sh)
```

For this **private** repository, pass your GitHub PAT once via `RESID_GH_TOKEN`:

```bash
export RESID_GH_TOKEN="ghp_your_token"
bash <(curl -fsSL -H "Authorization: Bearer $RESID_GH_TOKEN" https://raw.githubusercontent.com/AbolfazlTafakori/resid/main/install.sh)
```

After installation, manage the gateway anytime using:

```bash
resid          # interactive control menu
resid health   # container status, /api/readyz, PostgreSQL, Redis & TLS cert check
```

## شروع سریع سرور (Persian Quickstart)

نصب تک‌دستوری روی سرور لینوکس (پشتیبانی از دامنه، گواهی IP شش‌روزه Let's Encrypt، گواهی Self-Signed و حالت بدون TLS):

```bash
export RESID_GH_TOKEN="ghp_your_token"
bash <(curl -fsSL -H "Authorization: Bearer $RESID_GH_TOKEN" https://raw.githubusercontent.com/AbolfazlTafakori/resid/main/install.sh)
```

- **حالت خودکار (Automatic)**: تنها با ۳ سؤال (دامنه، گواهی IP، و تایید دیتابیس PostgreSQL داخل Docker) کل پشته (`api`, `admin`, `checkout`, `caddy`, `postgres`, `redis`) را راه‌اندازی می‌کند.
- **مدیریت روزانه با دستور `resid`**: مشاهده وضعیت، بررسی سلامت (`resid health`)، بکاپ و بازیابی آنی (`resid backup` / `resid restore`)، مشاهده لاگ سرویس‌ها (`resid logs api`)، تغییر رمز مدیر (`resid reset-admin`) و بروزرسانی با حفظ کلید رمزنگاری کارت‌ها (`resid update`).
- **نکته امنیتی حیاتی**: فایل `/opt/resid/.env.prod` شامل `APP_ENCRYPTION_KEY` (کلید رمزنگاری شماره کارت‌ها و کلیدهای API) است؛ حتماً در کنار بکاپ دیتابیس از آن نسخه پشتیبان تهیه کنید.

## Architecture

- **Monorepo**: `pnpm` workspaces + Turborepo
- **API (`apps/api`)**: NestJS 11 modular monolith, Zod validation, RFC 7807 `problem+json`, Pino structured logging, Redis token-bucket rate limiting, BullMQ workers (`webhook-delivery`, `order-expiry`), Swagger/OpenAPI at `/docs`
- **Database (`packages/db`)**: PostgreSQL 16 + Drizzle ORM + `drizzle-kit` migrations; all money stored as `BIGINT` Rial (`_rial`), all timestamps stored as UTC `TIMESTAMPTZ`
- **Shared (`packages/shared`)**: Zod schemas, Rial helpers, server crypto, and generated OpenAPI TypeScript client (`pnpm openapi:export`)
- **Admin (`apps/admin`)**: Next.js 15 App Router, RTL Persian UI (`Vazirmatn` self-hosted via `next/font/local`), Light/Dark theme, Tailwind + shadcn/ui + TanStack Table + Recharts + `cmdk`, BFF route handlers (`httpOnly` cookies), Jalali dates & Toman display (`÷ 10`)
- **Android (`apps/android`)**: Kotlin + Jetpack Compose (`minSdk 26`), Material 3 dynamic colors, Hilt DI, Room offline queue, WorkManager sync & 90s heartbeat (`queue_depth`), `RECEIVE_SMS` only (verified no `READ_SMS`), `NotificationListenerService`

## 3-Command Quickstart

> Start here: choose Path A (Debug LAN), Path B (Release LAN + Local CA HTTPS), or Path C (VPS Production) in **[GETTING-STARTED.md](file:///d:/Project%20File/Cart/GETTING-STARTED.md)**, then use **[FIELD-TEST.md](file:///d:/Project%20File/Cart/FIELD-TEST.md)** for real-phone checklists & 14 triage decision trees.

> Note: `docker-compose.yml` binds PostgreSQL to host port `5433` by default (`POSTGRES_PORT=5433` in `.env.example` -> container `5432`) so it does not collide with an existing local PostgreSQL instance on `5432`.

```bash
cp .env.example .env && cp apps/api/.env.example apps/api/.env && cp apps/admin/.env.example apps/admin/.env
docker compose up -d db redis && pnpm install && pnpm db:migrate && pnpm db:seed
pnpm dev
```

Quick diagnostic & synthetic SMS test tools:
- `node scripts/diagnose.mjs` — one-screen color-coded health & queue summary (exits 1 if critical)
- `powershell -ExecutionPolicy Bypass -File .\scripts\simulate-sms.ps1` — reserves order + signs HMAC SMS ingest + checks `paid` status
- `powershell -ExecutionPolicy Bypass -File .\scripts\create-local-ca.ps1` — creates Local LAN CA & Caddy HTTPS config for Release APK testing on Wi-Fi

Expected key outputs on a clean clone:
- `pnpm db:migrate` -> `Migrations applied cleanly.`
- `pnpm db:seed` -> Prints one-time demo credentials (`adminEmail`, `adminPassword`, `apiKeyId`, `apiKeySecret`, `deviceId`, `deviceSecret`).
- **Security reminder**: Immediately change the seeded admin password and enable TOTP (2FA) via `/merchants` / Admin security before exposing any non-local environment.
- API + Swagger UI: `http://localhost:3001/docs` (health: `/healthz`, `/readyz`)
- Persian RTL Admin Panel: `http://localhost:3000`

## Live Verified `curl` Walkthrough (with Local Webhook Receiver)

Captured verbatim against live PostgreSQL 16 (`127.0.0.1:5433`), Redis 7 (`127.0.0.1:6379`), and NestJS API (`127.0.0.1:3001`) using Git Bash `curl` (sending UTF-8 Persian payloads via `--data-binary @file`):

### 3a. Reserve unique payment amount (`POST /v1/orders`)

Merchant HMAC input is `${rawBody}${timestamp}` signed with `key_secret`:

```bash
TS=$(date +%s)
printf '%s' "{\"merchant_order_ref\":\"CURL-E2E-${TS}\",\"base_amount_rial\":10000}" > o.json
SIG=$( (cat o.json; printf '%s' "$TS") | openssl dgst -sha256 -hmac "$API_SECRET" | awk '{print $NF}')
curl -sS -X POST "http://127.0.0.1:3001/v1/orders" \
  -H "Content-Type: application/json" \
  -H "X-Api-Id: rk_demo_001" \
  -H "X-Timestamp: $TS" \
  -H "X-Signature: $SIG" \
  --data-binary @o.json
```

Captured response:

```json
{"order_id":"61dd8c3c-8db7-43d6-a92d-b135e4ea4355","total_amount_rial":10154,"code":154,"expires_at":"2026-12-06T14:03:07.288Z","card_number_masked":"6037-99**-****-1234"}
```

### 3b. Relay raw Bank Melli SMS from Android device (`POST /v1/ingest`)

Device HMAC input is `${timestamp}${nonce}${rawBody}` signed with `device_secret`:

```bash
# UTF-8 JSON written to i.json:
# {"source":"sms","sender":"BankMelli","package_name":null,"body":"بانک ملی ایران\nواریز به حساب\nمبلغ: 10154 ریال","bank_ts":"2026-12-06T13:48:07.000Z"}
SIG2=$( (printf '%s' "${TS2}${NONCE2}"; cat i.json) | openssl dgst -sha256 -hmac "$DEVICE_SECRET" | awk '{print $NF}')
curl -sS -X POST "http://127.0.0.1:3001/v1/ingest" \
  -H "Content-Type: application/json" \
  -H "X-Device-Id: be925c2b-9078-4ee9-ae54-c77f415b2af7" \
  -H "X-Timestamp: $TS2" \
  -H "X-Nonce: $NONCE2" \
  -H "X-Signature: $SIG2" \
  --data-binary @i.json
```

Captured response:

```json
{"accepted":true,"dedupe":false,"match":true,"inbound_id":"e1e3ff07-e502-4790-b9b2-9f7708c8d099","match_status":"matched","order_id":"61dd8c3c-8db7-43d6-a92d-b135e4ea4355"}
```

### 3c. Signed webhook received at local echo server (`http://127.0.0.1:4010/webhook` -> `200 OK`)

Outbound webhook signature is `sha256=HMAC-SHA256(${body}${timestamp}, webhook_secret)`:

```json
{
  "deliveryNumber": 1,
  "method": "POST",
  "url": "/webhook",
  "headers": {
    "x-resid-event": "order.paid",
    "x-resid-delivery-id": "80246cc8-3b82-4ea3-9a4a-c7d1d350e379",
    "x-resid-timestamp": "1796564888",
    "x-resid-signature": "sha256=6cfd12703468f711661259df129b20a514d2155a49edcec975d0c376cdaa8a6c"
  },
  "body": {
    "code": 154,
    "event": "order.paid",
    "card_id": "1188f76d-7d42-44f6-86e9-aa4754f30db2",
    "paid_at": "2026-12-06T13:48:08.523Z",
    "order_id": "61dd8c3c-8db7-43d6-a92d-b135e4ea4355",
    "base_amount_rial": 10000,
    "total_amount_rial": 10154,
    "matched_inbound_id": "e1e3ff07-e502-4790-b9b2-9f7708c8d099",
    "merchant_order_ref": "CURL-E2E-1796564886"
  }
}
```

### 3d. Inspect paid order and 4-step timeline (`GET /v1/orders/:id`)

```bash
SIG3=$(printf '%s' "$TS3" | openssl dgst -sha256 -hmac "$API_SECRET" | awk '{print $NF}')
curl -sS "http://127.0.0.1:3001/v1/orders/61dd8c3c-8db7-43d6-a92d-b135e4ea4355" \
  -H "X-Api-Id: rk_demo_001" \
  -H "X-Timestamp: $TS3" \
  -H "X-Signature: $SIG3"
```

Captured response:

```json
{"order":{"id":"61dd8c3c-8db7-43d6-a92d-b135e4ea4355","merchant_id":"8ef97c7a-b805-4327-a2e0-21d7365d96da","card_id":"1188f76d-7d42-44f6-86e9-aa4754f30db2","merchant_order_ref":"CURL-E2E-1796564886","base_amount_rial":10000,"code":154,"total_amount_rial":10154,"status":"paid","reserved_at":"2026-12-06T13:48:07.288Z","expires_at":"2026-12-06T14:03:07.288Z","cooldown_until":"2026-12-06T14:33:07.288Z","paid_at":"2026-12-06T13:48:08.523Z","matched_inbound_id":"e1e3ff07-e502-4790-b9b2-9f7708c8d099","metadata":{},"created_at":"2026-12-06T13:48:07.294Z","updated_at":"2026-12-06T13:48:08.523Z","card_number_masked":"6037-99**-****-1234","bank_code":"melli","sheba":"IR060170000000100324200001","owner_name":"فروشگاه نمونه رسید"},"timeline":[{"type":"order.reserved","at":"2026-12-06T13:48:07.288Z","detail":{"base_amount_rial":10000,"code":154,"total_amount_rial":10154}},{"type":"inbound.matched","at":"2026-12-06T13:48:08.481Z","detail":{"inbound_id":"e1e3ff07-e502-4790-b9b2-9f7708c8d099","source":"sms","sender":"BankMelli","bank_ts":"2026-12-06T13:48:07.000Z"}},{"type":"order.paid","at":"2026-12-06T13:48:08.523Z","detail":{"matched_inbound_id":"e1e3ff07-e502-4790-b9b2-9f7708c8d099"}},{"type":"webhook.sent","at":"2026-12-06T13:48:08.662Z","detail":{"delivery_id":"80246cc8-3b82-4ea3-9a4a-c7d1d350e379","event":"order.paid","attempts":1,"response_code":200}}],"inbound_messages":[{"id":"e1e3ff07-e502-4790-b9b2-9f7708c8d099","source":"sms","sender":"BankMelli","package_name":null,"body":"بانک ملی ایران\nواریز به حساب\nمبلغ: 10154 ریال","bank_ts":"2026-12-06T13:48:07.000Z","received_at":"2026-12-06T13:48:08.481Z","parsed":{"bankCode":"melli","patternId":"e3d38401-eaba-4c28-8e01-17568ae168f4","amountRial":10154,"amountUnit":"rial","rawAmountText":"10154","patternVersion":1},"match_status":"matched"}],"webhook_deliveries":[{"id":"80246cc8-3b82-4ea3-9a4a-c7d1d350e379","event":"order.paid","status":"sent","attempts":1,"response_code":200,"last_error":null,"sent_at":"2026-12-06T13:48:08.662Z","created_at":"2026-12-06T13:48:08.479Z"}]}
```

### 3e. Replay the same ingest payload (`dedupe: true`, zero duplicate webhook)

Re-sending `i.json` with a fresh `X-Timestamp` / `X-Nonce` / `X-Signature`:

```bash
SIG4=$( (printf '%s' "${TS4}${NONCE4}"; cat i.json) | openssl dgst -sha256 -hmac "$DEVICE_SECRET" | awk '{print $NF}')
curl -sS -X POST "http://127.0.0.1:3001/v1/ingest" \
  -H "Content-Type: application/json" \
  -H "X-Device-Id: be925c2b-9078-4ee9-ae54-c77f415b2af7" \
  -H "X-Timestamp: $TS4" \
  -H "X-Nonce: $NONCE4" \
  -H "X-Signature: $SIG4" \
  --data-binary @i.json
```

Captured response & echo server delivery count:

```json
{"accepted":true,"dedupe":true,"match":true,"inbound_id":"e1e3ff07-e502-4790-b9b2-9f7708c8d099","match_status":"matched","order_id":"61dd8c3c-8db7-43d6-a92d-b135e4ea4355"}
```

```text
WEBHOOK_DELIVERY_COUNT=1
```

### 3f. Rounded-amount SMS (`unmatched`, visible in `/v1/admin/unmatched` queue)

```bash
# UTF-8 JSON written to u.json:
# {"source":"sms","sender":"BankMelli","package_name":null,"body":"بانک ملی ایران\nواریز به حساب\nمبلغ: 500000 ریال\nمانده: 15,000,000 ریال","bank_ts":"2026-12-06T13:48:13.000Z"}
SIG5=$( (printf '%s' "${TS5}${NONCE5}"; cat u.json) | openssl dgst -sha256 -hmac "$DEVICE_SECRET" | awk '{print $NF}')
curl -sS -X POST "http://127.0.0.1:3001/v1/ingest" \
  -H "Content-Type: application/json" \
  -H "X-Device-Id: be925c2b-9078-4ee9-ae54-c77f415b2af7" \
  -H "X-Timestamp: $TS5" \
  -H "X-Nonce: $NONCE5" \
  -H "X-Signature: $SIG5" \
  --data-binary @u.json

curl -sS "http://127.0.0.1:3001/v1/admin/unmatched?limit=10" \
  -H "Authorization: Bearer $TOKEN"
```

Captured ingest response & admin queue match:

```json
{"accepted":true,"dedupe":false,"match":false,"inbound_id":"7ccde3ed-fc0c-4230-ad42-7e1fb4c8e872","match_status":"unmatched","order_id":null}
```

```json
{
  "totalCount": 7,
  "foundInQueue": true,
  "item": {
    "id": "7ccde3ed-fc0c-4230-ad42-7e1fb4c8e872",
    "merchant_id": "8ef97c7a-b805-4327-a2e0-21d7365d96da",
    "device_id": "be925c2b-9078-4ee9-ae54-c77f415b2af7",
    "card_id": "1188f76d-7d42-44f6-86e9-aa4754f30db2",
    "source": "sms",
    "sender": "BankMelli",
    "package_name": null,
    "body": "بانک ملی ایران\nواریز به حساب\nمبلغ: 500000 ریال\nمانده: 15,000,000 ریال",
    "bank_ts": "2026-12-06T13:48:13.000Z",
    "received_at": "2026-12-06T13:48:13.772Z",
    "parsed": {
      "bankCode": "melli",
      "patternId": "e3d38401-eaba-4c28-8e01-17568ae168f4",
      "amountRial": 500000,
      "amountUnit": "rial",
      "rawAmountText": "500000",
      "patternVersion": 1
    },
    "match_status": "unmatched",
    "failure_reason": "NO_MATCHING_PENDING_ORDER",
    "candidate_orders": []
  }
}
```

## Quality & Build Commands

```bash
pnpm openapi:export      # Export OpenAPI spec from NestJS and regenerate packages/shared client
pnpm build               # Build all TS packages and Next.js admin
pnpm typecheck           # Strict TypeScript check across all workspaces
pnpm lint                # ESLint across all workspaces
pnpm test                # Vitest unit tests
pnpm test:integration    # Testcontainers PostgreSQL + Redis end-to-end suite (requires Docker)
```

## Android Release Signing & Field Documentation

> **WARNING: Losing your release keystore (`resid-release.jks`) means NO future app updates can install over phones already in the field — keep at least 3 encrypted backups in separate physical locations.** Never commit `*.jks`, `*.keystore`, or `apps/android/keystore.properties` to git (verify via `git check-ignore`). Copy [apps/android/keystore.properties.example](file:///d:/Project%20File/Cart/apps/android/keystore.properties.example) to gitignored `apps/android/keystore.properties` or set `RESID_KEYSTORE_*` environment variables when building release APKs.

```bash
cd apps/android
./gradlew assembleDebug assembleRelease testDebugUnitTest
```

**How releases are built now:** phones in the field run the id `ir.resid.app.debug`, signed with the owner's `resid-installed-app.keystore` (not `resid-release.jks`). Every update must keep both, otherwise it cannot install over the current app.

1. Raise `VERSION_CODE` and `VERSION_NAME` in `apps/android/version.properties` and push. The **Android** GitHub workflow runs the tests and builds an unsigned APK.
2. Download the `resid-unsigned` artifact, run `zipalign`, then sign it with `apksigner` and that keystore.
3. Publish it with the same version code the APK contains. A higher number makes the app ask for the update forever.

### Phase 3 Operations & Field Guides
- [PRODUCTION-DEPLOY.md](file:///d:/Project%20File/Cart/PRODUCTION-DEPLOY.md) — Production `docker-compose.prod.yml` stack, `Caddyfile` HTTPS/LAN proxy, first-setup 2FA, and `pg_dump` backups
- [BANK-COVERAGE.md](file:///d:/Project%20File/Cart/BANK-COVERAGE.md) — 21 Iranian bank SMS parsers, `TODO_VERIFY` sender table, and Android bank-app package whitelist
- [FIELD-TEST.md](file:///d:/Project%20File/Cart/FIELD-TEST.md) — 15-minute physical phone test checklist & troubleshooting tree
- [PHASE-3-READY.md](file:///d:/Project%20File/Cart/PHASE-3-READY.md) — Android installation, 8-digit single-use pairing (10m TTL), Restricted Settings, and OEM keep-alive guide
- [docs/merchant-guide.md](file:///d:/Project%20File/Cart/docs/merchant-guide.md) — Persian merchant onboarding guide (login `/panel/login`, branding, API keys, webhooks & SDK return verification)
- [docs/transaction-types.md](docs/transaction-types.md) — Persian reference: which transaction kinds confirm an order, and why others do not
- [docs/integration.md](file:///d:/Project%20File/Cart/docs/integration.md) — Developer webhook, payment link, and signed return URL cookbook

## Multi-Merchant Panel, Password Reset & Public APK Distribution

- **Two Roles in `apps/admin`**: Platform `owner` users access `/dashboard`, `/merchants`, `/plans`, `/settlement`, `/sender-proposals`, `/releases`; invited `merchant` users sign in at `/panel/login` and operate inside the isolated `/panel/*` portal (`TenancyGuard` scoped).
- **No Outbound Email**: Creating a merchant portal account (`/merchants/[id]/users`) or clicking **Reset Password** displays a single-use temporary password **once** in the admin UI (requiring immediate password change + TOTP setup at `/first-setup` on next login).
- **Public APK Distribution**: Publish any signed APK once via **Admin -> App Releases** (`/releases`, `POST /v1/admin/app-releases`). It immediately powers `/download` (on `pay.<domain>`), `/panel/download`, `GET /dl/latest.json`, and `GET /dl/latest.apk` (`302` -> `/dl/<version>/resid.apk` with SHA-256 verification).
