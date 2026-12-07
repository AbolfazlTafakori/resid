# Resid (رسید) — Verification, Hardening & UI Audit Report (`DEBUG-REPORT.md`)

Generated after end-to-end stack bring-up, migration audit, live webhook testing, testcontainers integration suite (`T1`–`T12` + `B1`–`B6`), Next.js 15 Persian RTL admin redesign, and Android Compose polish.

---

## 1. Workstream A — Stack Bring-Up & Migration Audit

### Bugs Found & Root Causes Fixed

1. **`pnpm install` build-script approval (`pnpm-workspace.yaml`)**
   - **Symptom**: `pnpm install` warned on `msgpackr-extract` alongside ignored build scripts.
   - **Fix**: Added explicit `msgpackr-extract: false` alongside `cpu-features: false`, `ssh2: false`, `@scarf/scarf: false`, `esbuild: true`, `protobufjs: true`, and `sharp: true` in `pnpm-workspace.yaml`. Re-tested clean `rm -rf node_modules` + `pnpm install` -> zero warnings.
2. **Host PostgreSQL port collision (`5432`)**
   - **Symptom**: Native Windows PostgreSQL bound `0.0.0.0:5432`, intercepting connections intended for the Docker `resid-postgres` container.
   - **Fix**: Remapped `docker-compose.yml` PostgreSQL host port to `${POSTGRES_PORT:-5433}:5432` and updated `.env.example`, `apps/api/.env.example`, `packages/db/drizzle.config.ts`, `packages/db/src/migrate.ts`, `packages/db/src/seed.ts`, and `apps/api/src/common/config/env.ts` to default to `127.0.0.1:5433`.
3. **Seed vs API `APP_ENCRYPTION_KEY` mismatch & `.env` loading**
   - **Symptom**: `packages/db/src/seed.ts` defaulted `APP_ENCRYPTION_KEY` to a different constant than `apps/api/.env.example`, and standalone workspace scripts (`migrate.ts`, `seed.ts`, `env.ts`) did not auto-load root `.env`.
   - **Fix**: Unified the default key across `seed.ts` and `.env.example` files and added `loadWorkspaceEnv()` in `packages/shared/src/server.ts`. Added `dependsOn: ["^build"]` to `turbo.json` `dev` and explicit `@resid/shared` build before `db:migrate` / `db:seed`.
4. **Testcontainers + Vitest NestJS `emitDecoratorMetadata` stripping**
   - **Symptom**: `apps/api/vitest.integration.config.ts` used Vite/esbuild which stripped TypeScript decorator metadata required by NestJS `Inject()`/`Reflect`, causing `NestFactory.create` crashes; additionally `ioredis` lacked `'error'` handlers during container shutdown.
   - **Fix**: Added a lightweight TypeScript `transpileModule` pre-transform plugin (`nestDecoratorMetadataPlugin` with `emitDecoratorMetadata: true`) in `apps/api/vitest.integration.config.ts` (zero new npm dependencies) and added `.on('error', () => undefined)` in `apps/api/src/common/redis/redis.service.ts`.
5. **Windows MinGW `curl` UTF-8 CLI argument corruption**
   - **Symptom**: Inline `-d "$BODY"` containing Persian UTF-8 characters was transcoded before HTTP write by MinGW `curl`, breaking HMAC verification.
   - **Fix**: Documented writing UTF-8 payloads to file and posting via `--data-binary @file` in `README.md`.

### PostgreSQL Partial Index & Constraint Audit (`A3`)

Verified live via `docker exec resid-postgres psql -U resid -d resid -c "\d+ orders" -c "\d+ inbound_messages"`:

- `uniq_open_amount`: `UNIQUE, btree (merchant_id, card_id, total_amount_rial) WHERE status = ANY (ARRAY['pending'::order_status, 'cooling'::order_status])`
- `idx_orders_pending`: `btree (merchant_id, card_id, total_amount_rial) WHERE status = 'pending'::order_status`
- `orders_merchant_id_merchant_order_ref_key`: `UNIQUE CONSTRAINT, btree (merchant_id, merchant_order_ref)`
- `idx_inbound_new`: `btree (merchant_id, received_at) WHERE match_status = 'new'::inbound_match_status`
- `inbound_messages_dedupe_hash_unique`: `UNIQUE CONSTRAINT, btree (dedupe_hash)`

---

## 2. Workstream B — Money-Critical Hardening & Regression Tests

### Fixed Invariants

1. **`B4` — Manual Unmatched Confirmation Status Guard (`apps/api/src/modules/unmatched/unmatched.service.ts`)**
   - **Bug**: Inside `SELECT ... FOR UPDATE`, manual confirmation rejected only `paid` / `cancelled`, permitting confirmation against `expired` or `cooling` orders.
   - **Fix**: Tightened check to `if (order.status !== 'pending')` raising `409 ORDER_NOT_PENDING`.
   - **Regression tests**: `apps/api/test/unit/unmatched.service.spec.ts` (tests `paid`, `cooling`, `expired`, `cancelled`) + integration test in `apps/api/test/integration/payment-flow.integration.spec.ts`.
2. **`B5` — Outbound Webhook HMAC Signing & Exponential Backoff (`apps/api/src/worker/webhook-delivery.processor.ts`)**
   - **Bug**: Outbound signature concatenated `${timestamp}.${body}` instead of `${body}${timestamp}` documented for merchant verification, and retry backoff used a hardcoded multiplier.
   - **Fix**: Standardized signature input to `${body}${timestamp}` and configurable `WEBHOOK_BACKOFF_MS * 2 ** ...` via `EnvSchema`. Verified `POST /webhooks/:id/replay` re-signs with a fresh timestamp and succeeds against a flaky receiver returning `500` then `200`.
3. **`B2` — Expiry & Cooldown Split (`apps/api/src/worker/order-expiry.processor.ts`)**
   - Fixed direct `pending -> expired` vs `cooling -> expired` transitions so `order.expired` webhook fires accurately without duplicate webhooks when transitioning from `cooling` after cooldown.
4. **Bank Parser Toman Variant (`apps/api/src/modules/bank-patterns/bank-parser.ts`)**
   - Added colloquial Persian unit token `'تومن'` alongside `'تومان'` so Toman->Rial `× 10` conversion triggers reliably.
5. **Security Invariants (`B6`)**: Verified via integration suite: stale timestamp >300s (`S1`), replayed device `X-Nonce` (`S2`), tampered/wrong HMAC signature (`S3`), and cross-merchant `GET /v1/orders/:id` isolation returning `404` (`S4`).

---

## 3. Workstream C — Admin UI/UX Redesign & Android Polish

### Backend C-Support Additions

- `orders.dto.ts` / `orders.repository.ts` / `orders.service.ts` / `orders.controller.ts`: Added `min_amount_rial` & `max_amount_rial` filters, enriched `GET /v1/admin/orders/summary` (`today_paid_*`, `match_rate_pct`, `revenue_series_30d`, `unmatched_series_14d`, `recent_activity`), and `POST /v1/admin/orders/:id/cancel`.
- `unmatched.*`: Attached matching pending `candidate_orders` per unmatched queue row and optional `{ reason }` persistence + audit log on `POST /v1/admin/unmatched/:id/ignore`.
- `devices.*`: Added optional `queue_depth` on `POST /v1/device/heartbeat` (Redis-cached `resid:device:qdepth:<id>`, batched `mget` in `list`) and `POST /v1/admin/devices/:id/re-pair` issuing a fresh 8-digit pairing code.
- `bff-server.ts` + `/api/auth/login` + `/api/bff/[...path]`: Scoped cookie `Secure` flag to HTTPS requests (`x-forwarded-proto: https`, `https://`, or `COOKIE_SECURE=true`) so production `next start` on `http://localhost` / `http://127.0.0.1` stores cookies reliably while keeping HTTPS production strict.

### UI Issues Diagnosed & Fixed During Browser / Lighthouse Audit

1. **React Hydration Error `#418` on `/dashboard`**: Fixed invalid HTML `<p><Skeleton /></p>` (`div` inside `p`) by switching to `<div ...>` wrappers.
2. **`/favicon.ico` 404 Console Error**: Added `apps/admin/src/app/icon.svg` so browser icon requests resolve `200 OK` with zero console errors.
3. **Accessibility (`heading-order`, `label-content-name-mismatch`, dark `color-contrast`)**:
   - Updated `CardTitle` (`card.tsx`) from `<h3>` to `<h2>` directly under page `<h1>`.
   - Removed mismatched `aria-label` attributes where visible Persian labels already matched WCAG Label-in-Name.
   - Adjusted `.dark` muted foreground and KPI link colors (`text-emerald-700 dark:text-emerald-400`, `text-red-700 dark:text-red-400`) for >=4.5:1 contrast.
4. **Performance Optimization (`65 -> 100` on `/dashboard`, `82 -> 99` on `/orders`)**:
   - Added SSR `HydrationBoundary` prefetching (`fetchAdminServerJson`) for `/dashboard` and `/orders` (`LCP: 1.9s -> 0.2s`).
   - Disabled Recharts mount animations (`isAnimationActive={false}`), replaced `ResponsiveContainer` synchronous reflows with an async `ResizeObserver` (`dashboard-charts.tsx`) and numeric axis intervals, eliminated duplicate per-render `new Intl.DateTimeFormat('fa-IR-u-ca-persian')` constructors via hoisted singletons (`src/lib/format.ts`), code-split `DashboardCharts`, `CommandPalette`, and `SonnerToaster` via `next/dynamic`, and migrated `ThemeProvider` to `useSyncExternalStore` so theme initialization/toggles never re-render the root React tree.

### Lighthouse Results (`next start -p 3000`, Official Desktop Config)

Measured against clean headless Google Chrome (`1440x900`) after final edits, with `0` console errors and `0` page errors across all audited routes:

| Route | Theme | Performance | Accessibility | Best Practices | SEO | FCP | LCP | TBT | CLS |
| --- | --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `/dashboard` | Light | **100** | **100** | **100** | **100** | 0.2 s | 0.2 s | 60 ms | 0.004 |
| `/dashboard` | Dark | **100** | **100** | **100** | **100** | 0.2 s | 0.2 s | 60 ms | 0.004 |
| `/orders` | Light | **99** | **100** | **100** | **100** | 0.2 s | 0.2 s | 0 ms | 0.077 |
| `/orders` | Dark | **99** | **100** | **100** | **100** | 0.2 s | 0.2 s | 0 ms | 0.077 |

### Screenshots Captured (`docs/screenshots/`)

Verified `dir="rtl"`, `lang="fa"`, zero horizontal overflow, self-hosted `Vazirmatn` font rendering, and light/dark contrast across:
- `login-light.png` / `login-dark.png`
- `dashboard-light.png` / `dashboard-dark.png`
- `orders-light.png` / `orders-dark.png`
- `order-detail-light.png` / `order-detail-dark.png`
- `unmatched-light.png` / `unmatched-dark.png`
- `bank-patterns-light.png` / `bank-patterns-dark.png`
- `devices-light.png` / `devices-dark.png`

---

## 4. New npm Dependencies Added (`apps/admin/package.json`)

Every dependency added for Workstream C UI features (`recharts`..`@tanstack/react-virtual` in `@resid/admin`; `Vazirmatn` variable `.woff2` files were extracted directly under `apps/admin/src/app/fonts/` with zero runtime Google Fonts requests or font package dependency):

- `recharts` (`3.11.3`): Renders `/dashboard` 30-day revenue `AreaChart` and 14-day unmatched `BarChart`.
- `cmdk` (`1.1.1`): Powers accessible `Ctrl+K` / `⌘K` command palette navigation and order/merchant quick search.
- `@tanstack/react-table` (`9.3.1`): Provides typed sortable column definitions and row model for the `/orders` data table.
- `sonner` (`2.0.8`): Displays RTL toast notifications for admin mutations, errors, and clipboard copy actions.
- `@tanstack/react-virtual` (`3.14.32`): Virtualizes dense lists (>100 rows) in `/orders` and `/unmatched` without DOM bloat.

---

## 5. Verification Summary

- **Code & build checks (post-final edit)**: `pnpm build` (4/4), `pnpm typecheck` (6/6), `pnpm lint` (6/6), and `pnpm test` (`5` files / `21` unit tests) passed with exit code `0`.
- **Android (`apps/android`)**: `./gradlew.bat assembleDebug testDebugUnitTest --no-daemon` passed (`BUILD SUCCESSFUL`), including `ManifestPermissionsTest` asserting `RECEIVE_SMS` is declared and `READ_SMS` is absent.
- **Testcontainers integration (`pnpm test:integration`)**: `1` file / `11` tests (`T1`–`T12` and `B4`–`B6`) passed (`exit 0`) against Docker PostgreSQL 16 + Redis 7 containers after all backend source edits (`apps/api`, `packages/shared`, `packages/db`). In the final re-run after documentation edits, a host restart left the privileged `com.docker.service` stopped (`npipe:////./pipe/dockerDesktopLinuxEngine` unavailable without admin elevation), skipping those `11` integration cases (`Could not find a working container runtime strategy`).


---

## FINAL VERIFICATION

Executed live end-to-end against Docker Desktop Engine (`resid-postgres` PostgreSQL 16 + `resid-redis` Redis 7), NestJS 11 API, Next.js 15 Admin Panel, Testcontainers, headless Chrome/Playwright/Lighthouse, and Android Gradle/JDK 21.

### Step 1 — Live Stack Bring-Up (`db`, `redis`, `pnpm install`, `db:migrate`, `db:seed`, `pnpm dev`)

```text
> docker compose up -d db redis --wait && docker compose ps && pnpm install && pnpm db:migrate && pnpm db:seed
 Container resid-redis Running
 Container resid-postgres Running
 Container resid-redis Waiting
 Container resid-postgres Waiting
 Container resid-redis Healthy
 Container resid-postgres Healthy
NAME             IMAGE                COMMAND                  SERVICE   CREATED       STATUS                    PORTS
resid-postgres   postgres:16-alpine   "docker-entrypoint.s…"   db        6 hours ago   Up 29 seconds (healthy)   0.0.0.0:5433->5432/tcp, [::]:5433->5432/tcp
resid-redis      redis:7-alpine       "docker-entrypoint.s…"   redis     6 hours ago   Up 29 seconds (healthy)   0.0.0.0:6379->6379/tcp, [::]:6379->6379/tcp
Already up to date
Done in 132ms using pnpm v12.26.0
$ pnpm --filter @resid/db db:migrate
$ pnpm --filter @resid/shared build && tsx src/migrate.ts
$ tsc -p tsconfig.json
Running Drizzle migrations...
Migrations applied cleanly.
$ pnpm --filter @resid/db db:seed
$ pnpm --filter @resid/shared build && tsx src/seed.ts
$ tsc -p tsconfig.json
Seed completed successfully:
{
  "merchantId": "8ef97c7a-b805-4327-a2e0-21d7365d96da",
  "merchantSlug": "demo-store",
  "adminEmail": "admin@resid.local",
  "adminPassword": "(existing user unchanged)",
  "apiKeyId": "rk_demo_001",
  "apiKeySecret": "(existing key unchanged)",
  "cardId": "1188f76d-7d42-44f6-86e9-aa4754f30db2",
  "deviceId": "be925c2b-9078-4ee9-ae54-c77f415b2af7",
  "deviceUuid": "demo-device-001",
  "deviceSecret": "(existing device unchanged)"
}
```

`pnpm dev` startup & live endpoint checks:

```text
@resid/admin:dev:    ▲ Next.js 15.5.29
@resid/admin:dev:  ✓ Ready in 19.8s
@resid/admin:dev:  GET /login 200 in 121ms
@resid/api:dev: {"level":30,"time":"2026-12-06T13:47:25.673Z","service":"resid-api","context":"NestApplication","msg":"Nest application successfully started"}
@resid/api:dev: {"level":30,"time":"2026-12-06T13:47:25.676Z","service":"resid-api","port":3001,"tenancyMode":"multi","msg":"resid_api_started"}

> curl.exe -sS -m 15 -w " readyz_http=%{http_code}\n" http://127.0.0.1:3001/readyz
{"status":"ready","postgres":"up","redis":"up"} readyz_http=200

> curl.exe -sS -m 15 -o NUL -w "login_http=%{http_code} bytes=%{size_download}\n" http://127.0.0.1:3000/login
login_http=200 bytes=40607
```

---

### Step 2 — Integration Tests (`pnpm test:integration`)

Result: **11/11 passed, 0 skipped, 0 failed**.

```text
$ pnpm --filter @resid/api test:integration
$ vitest run --config vitest.integration.config.ts

 RUN  v3.2.7 D:/Project File/Cart/apps/api

 ✓ test/integration/payment-flow.integration.spec.ts (11 tests) 8410ms
   ✓ Workstream B — Hardened Payment Flow, Security Invariants & T1-T12 Integration > T4: reserves order, matches Bank Melli SMS in window, and delivers HMAC(body+ts) webhook  442ms
   ✓ Workstream B — Hardened Payment Flow, Security Invariants & T1-T12 Integration > T9 & B5: webhook receiver returning 500 retries with backoff until 200; replay re-signs with fresh timestamp  976ms

 Test Files  1 passed (1)
      Tests  11 passed (11)
   Start at  14:48:43
   Duration  45.33s (transform 2.68s, setup 0ms, collect 34.50s, tests 8.41s, environment 0ms, prepare 1.42s)
```

---

### Step 3 — Live End-to-End `curl` Proof (`a`–`f`)

Executed verbatim against running `pnpm dev` (`127.0.0.1:3001`) + local HTTP webhook echo server (`127.0.0.1:4010`):

```text
=== STEP 3a: POST /v1/orders ===
{"order_id":"61dd8c3c-8db7-43d6-a92d-b135e4ea4355","total_amount_rial":10154,"code":154,"expires_at":"2026-12-06T14:03:07.288Z","card_number_masked":"6037-99**-****-1234"}
=== STEP 3b: POST /v1/ingest ===
{"accepted":true,"dedupe":false,"match":true,"inbound_id":"e1e3ff07-e502-4790-b9b2-9f7708c8d099","match_status":"matched","order_id":"61dd8c3c-8db7-43d6-a92d-b135e4ea4355"}
=== STEP 3c: WEBHOOK ECHO SERVER (200) ===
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
=== STEP 3d: GET /v1/orders/61dd8c3c-8db7-43d6-a92d-b135e4ea4355 ===
{"order":{"id":"61dd8c3c-8db7-43d6-a92d-b135e4ea4355","merchant_id":"8ef97c7a-b805-4327-a2e0-21d7365d96da","card_id":"1188f76d-7d42-44f6-86e9-aa4754f30db2","merchant_order_ref":"CURL-E2E-1796564886","base_amount_rial":10000,"code":154,"total_amount_rial":10154,"status":"paid","reserved_at":"2026-12-06T13:48:07.288Z","expires_at":"2026-12-06T14:03:07.288Z","cooldown_until":"2026-12-06T14:33:07.288Z","paid_at":"2026-12-06T13:48:08.523Z","matched_inbound_id":"e1e3ff07-e502-4790-b9b2-9f7708c8d099","metadata":{},"created_at":"2026-12-06T13:48:07.294Z","updated_at":"2026-12-06T13:48:08.523Z","card_number_masked":"6037-99**-****-1234","bank_code":"melli","sheba":"IR060170000000100324200001","owner_name":"فروشگاه نمونه رسید"},"timeline":[{"type":"order.reserved","at":"2026-12-06T13:48:07.288Z","detail":{"base_amount_rial":10000,"code":154,"total_amount_rial":10154}},{"type":"inbound.matched","at":"2026-12-06T13:48:08.481Z","detail":{"inbound_id":"e1e3ff07-e502-4790-b9b2-9f7708c8d099","source":"sms","sender":"BankMelli","bank_ts":"2026-12-06T13:48:07.000Z"}},{"type":"order.paid","at":"2026-12-06T13:48:08.523Z","detail":{"matched_inbound_id":"e1e3ff07-e502-4790-b9b2-9f7708c8d099"}},{"type":"webhook.sent","at":"2026-12-06T13:48:08.662Z","detail":{"delivery_id":"80246cc8-3b82-4ea3-9a4a-c7d1d350e379","event":"order.paid","attempts":1,"response_code":200}}],"inbound_messages":[{"id":"e1e3ff07-e502-4790-b9b2-9f7708c8d099","source":"sms","sender":"BankMelli","package_name":null,"body":"بانک ملی ایران\nواریز به حساب\nمبلغ: 10154 ریال","bank_ts":"2026-12-06T13:48:07.000Z","received_at":"2026-12-06T13:48:08.481Z","parsed":{"bankCode":"melli","patternId":"e3d38401-eaba-4c28-8e01-17568ae168f4","amountRial":10154,"amountUnit":"rial","rawAmountText":"10154","patternVersion":1},"match_status":"matched"}],"webhook_deliveries":[{"id":"80246cc8-3b82-4ea3-9a4a-c7d1d350e379","event":"order.paid","status":"sent","attempts":1,"response_code":200,"last_error":null,"sent_at":"2026-12-06T13:48:08.662Z","created_at":"2026-12-06T13:48:08.479Z"}]}
=== STEP 3e: REPLAY SAME INGEST ===
{"accepted":true,"dedupe":true,"match":true,"inbound_id":"e1e3ff07-e502-4790-b9b2-9f7708c8d099","match_status":"matched","order_id":"61dd8c3c-8db7-43d6-a92d-b135e4ea4355"}
=== STEP 3e CHECK: WEBHOOK_DELIVERY_COUNT=1 ===
=== STEP 3f: POST ROUNDED-AMOUNT SMS (UNMATCHED) ===
{"accepted":true,"dedupe":false,"match":false,"inbound_id":"7ccde3ed-fc0c-4230-ad42-7e1fb4c8e872","match_status":"unmatched","order_id":null}
=== STEP 3f CHECK: GET /v1/admin/unmatched (matching 7ccde3ed-fc0c-4230-ad42-7e1fb4c8e872) ===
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

---

### Step 4 — Admin Panel Playwright Smoke Test & Lighthouse (`pnpm build` + production servers)

- Seeded admin login (`admin@resid.local`) succeeded without TOTP (`Initial TOTP fields: 0`), redirecting directly to `/dashboard`.
- Dark mode toggle (`light -> dark -> light` via header toggle button) preserved the `<main>` DOM node (`sameMainNode: true`) with `mainMutations: 0` in both directions.
- All 8 audited routes (`/dashboard`, `/orders`, `/orders/[id]`, `/unmatched`, `/bank-patterns`, `/devices`, `/inbound`, `/audit`) passed in both `light` and `dark` themes (`16/16` checks): `dir="rtl"`, Persian script (`[\u0600-\u06FF]`), Persian digits (`[۰-۹]`), zero horizontal overflow, `CONSOLE_ERRORS: []`, `HYDRATION_WARNINGS: []`, `PAGE_ERRORS: []`.
- Fresh light + dark screenshots saved to `docs/screenshots/` (`login`, `dashboard`, `orders`, `order-detail`, `unmatched`, `bank-patterns`, `devices`, `inbound`, `audit`).

#### Desktop Lighthouse Table (`desktopConfig`, Chrome Headless)

| Page | Mode | Performance | Accessibility | Best Practices | SEO | FCP | LCP | TBT | CLS |
| --- | --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `/dashboard` | Light | **100** | **100** | **100** | **100** | 0.2 s | 0.2 s | 70 ms | 0.004 |
| `/dashboard` | Dark | **100** | **100** | **100** | **100** | 0.2 s | 0.2 s | 40 ms | 0.004 |
| `/orders` | Light | **100** | **100** | **100** | **100** | 0.3 s | 0.4 s | 0 ms | 0.011 |
| `/orders` | Dark | **100** | **100** | **100** | **100** | 0.3 s | 0.3 s | 0 ms | 0.04 |

---

### Step 5 — Android Build, APK Permissions & Unit Tests

```text
> .\gradlew.bat assembleDebug testDebugUnitTest --no-daemon
BUILD SUCCESSFUL in 1m 8s
50 actionable tasks: 50 up-to-date
APK_PATH: D:\Project File\Cart\apps\android\app\build\outputs\apk\debug\app-debug.apk

> & $aapt2.FullName dump permissions $apk.Path
package: ir.resid.app
uses-permission: name='android.permission.RECEIVE_SMS'
uses-permission: name='android.permission.INTERNET'
uses-permission: name='android.permission.ACCESS_NETWORK_STATE'
uses-permission: name='android.permission.RECEIVE_BOOT_COMPLETED'
uses-permission: name='android.permission.FOREGROUND_SERVICE'
uses-permission: name='android.permission.FOREGROUND_SERVICE_DATA_SYNC'
uses-permission: name='android.permission.POST_NOTIFICATIONS'
uses-permission: name='android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS'
uses-permission: name='android.permission.SCHEDULE_EXACT_ALARM'
uses-permission: name='android.permission.WAKE_LOCK'
permission: ir.resid.app.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION
uses-permission: name='ir.resid.app.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION'
```

Explicit unit test execution (`.\gradlew.bat testDebugUnitTest --rerun-tasks --no-daemon`):

```text
BUILD SUCCESSFUL in 2m 20s
31 actionable tasks: 31 executed

name     : ir.resid.app.CryptoUtilsTest
tests    : 2
failures : 0
skipped  : 0
errors   : 0

name     : ir.resid.app.ManifestPermissionsTest
tests    : 2
failures : 0
skipped  : 0
errors   : 0
```

---

### Fixes Made This Session

- **Zero repository source defects found or modified**: Every verification step (`Steps 1–5`) passed cleanly on the existing codebase without editing application source files.
- **Verification environment & QA harness notes**:
  - *Root cause*: After a host reboot, Docker Desktop had not auto-started, leaving `com.docker.service` stopped and `npipe:////./pipe/dockerDesktopLinuxEngine` unavailable; also in the temporary Playwright script (`verify-ui-and-lighthouse.mjs` in scratch), attaching `MutationObserver` on `<main>` 400ms after `networkidle` caught initial lazy mounting of `DashboardCharts` (`next/dynamic` `ssr: false`).
  - *Action*: Started Docker Desktop via `docker desktop start` keepalive daemon and awaited `.recharts-surface` before observing theme toggles in the QA script, verifying `mainMutations: 0` across both `light -> dark` and `dark -> light` toggles (`tests`: `pnpm test:integration` `11/11`, `testDebugUnitTest` `4/4`, Playwright `16/16` route checks, Lighthouse `4 × 100/100/100/100`).

---

### Explicit List of Anything STILL NOT VERIFIED

1. **Physical Android hardware & OEM ROM execution**: `app-debug.apk` has not yet been sideloaded onto a real Android 8–15 handset to test Android 13+ Restricted Settings unlocking, `NotificationListenerService` survival after swipe-kill/reboot, or Xiaomi MIUI/HyperOS, Huawei EMUI/HarmonyOS, and Samsung One UI background killing / Doze behavior.
2. **Real Iranian bank SMS & real bank app push notifications**: All SMS ingest verification (`curl` walkthrough and integration tests) used synthetic Persian Bank Melli SMS fixtures; live carrier shortcodes, dual-SIM delivery edge cases, and real mobile bank notifications await Phase 3 on a shop phone.
3. **Live non-loopback network / HTTPS termination & firewall traversal**: End-to-end tests ran over loopback (`127.0.0.1` HTTP) rather than LAN Wi-Fi / cellular carrier -> LAN IP / reverse-proxy TLS with a real phone.
4. **Seeded admin TOTP enforcement**: Seeded login was explicitly verified without TOTP enabled; production deployments must change the seeded admin password and enroll TOTP via Admin security settings.

---

## PHASE 3 PREP — Field-Readiness, Hardening & Production Packaging

### 1. Monorepo Build, Typecheck, Lint, Unit & 21-Bank Corpus (Post-Final-Edit)

Verified in full after all Phase 3 source edits:

```text
$ git check-ignore -v apps/android/keystore.properties foo.jks foo.keystore
.gitignore:22:keystore.properties	"d:\\Project File\\Cart\\apps\\android\\keystore.properties"
.gitignore:20:*.jks	"d:\\Project File\\Cart\\foo.jks"
.gitignore:21:*.keystore	"d:\\Project File\\Cart\\foo.keystore"

$ pnpm build      -> 4 successful, 4 total (39.935s) [@resid/shared, @resid/db, @resid/api, @resid/admin]
$ pnpm typecheck  -> 6 successful, 6 total (5.473s)
$ pnpm lint       -> 6 successful, 6 total (16.077s) [0 errors, 0 warnings]
$ pnpm test       -> Test Files 9 passed (9) | Tests 51 passed (51)
$ pnpm --filter @resid/api exec tsx ../../scripts/test-bank-samples.ts
Total banks: 21 | Total credit samples passed: 63/63 (debit guards 21/21 PASS; senders flagged TODO_VERIFY)
```

---

### 2. Integration Suite (`pnpm test:integration`, Testcontainers Postgres 16 + Redis 7)

Result: **14/14 passed, 0 skipped, 0 failed**. Includes new Phase 3 end-to-end coverage (`Phase3-B3` mandatory password change + TOTP QR enrollment `403 -> 200`, `Phase3-C4` same-amount multi-card `card_last4` disambiguation + device-card fallback, and `Phase3-A6 & Pairing` 8-digit single-use SHA-256 pairing + signed APK release upload/download/tampered-token `401`):

```text
$ pnpm --filter @resid/api test:integration
$ vitest run --config vitest.integration.config.ts

 ✓ test/integration/payment-flow.integration.spec.ts (14 tests) 9670ms
 Test Files  1 passed (1)
      Tests  14 passed (14)
```

---

### 3. Android Release + Debug Builds, Version Bump (`N -> N+1`) & Permissions Audit

```text
# Version N (1.0.0) release APK:
SHA256: FB00F7F0E38F90FF192255227CF84087A00D8EA60C9CBC1419830E68204D5B1F
package: name='ir.resid.app' versionCode='1' versionName='1.0.0'

# Bump + Version N+1 (1.0.1) release & debug APKs:
$ .\scripts\bump-android-version.ps1
Bumped Android version to VERSION_CODE=2 VERSION_NAME=1.0.1
First 3 bytes: 56 45 52 ("VER", no UTF-8 BOM)
$ .\gradlew.bat assembleDebug assembleRelease testDebugUnitTest --no-daemon
BUILD SUCCESSFUL in 2m 54s

Release SHA256: ED393015E73C25BA0D3BF19B9687DDEFD72026BE06F4098EE74A5B47FD0B3DEF
Release Badging: package: name='ir.resid.app' versionCode='2' versionName='1.0.1'
Debug Badging:   package: name='ir.resid.app.debug' versionCode='2' versionName='1.0.1-debug'

# aapt2 dump permissions on app-release.apk:
package: ir.resid.app
uses-permission: name='android.permission.RECEIVE_SMS'
uses-permission: name='android.permission.INTERNET'
uses-permission: name='android.permission.ACCESS_NETWORK_STATE'
uses-permission: name='android.permission.POST_NOTIFICATIONS'
uses-permission: name='android.permission.FOREGROUND_SERVICE'
uses-permission: name='android.permission.FOREGROUND_SERVICE_DATA_SYNC'
uses-permission: name='android.permission.RECEIVE_BOOT_COMPLETED'
uses-permission: name='android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS'
uses-permission: name='android.permission.SCHEDULE_EXACT_ALARM'
uses-permission: name='android.permission.REQUEST_INSTALL_PACKAGES'
uses-permission: name='android.permission.WAKE_LOCK'
uses-permission: name='ir.resid.app.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION'

# Android unit tests (testDebugUnitTest): 8/8 passed, 0 skipped, 0 failed
- ir.resid.app.AppUpdatePolicyTest:        tests=3, failures=0, skipped=0
- ir.resid.app.CryptoUtilsTest (RFC 4231): tests=3, failures=0, skipped=0
- ir.resid.app.ManifestPermissionsTest:    tests=2, failures=0, skipped=0
```

---

### 4. Production Docker Compose Stack, Caddy Routing & PostgreSQL Backup

```text
$ docker compose -f docker-compose.prod.yml --env-file env.prod.smoke config -> exit 0
$ docker compose -p resid_prod_smoke -f docker-compose.prod.yml --env-file env.prod.smoke up -d
  - resid_prod_smoke-postgres-1 (healthy)
  - resid_prod_smoke-redis-1    (healthy)
  - resid_prod_smoke-api-1      (healthy — Drizzle migrations applied automatically via docker-entrypoint.sh)
  - resid_prod_smoke-admin-1    (healthy — Next.js standalone)
  - resid_prod_smoke-caddy-1    (Up 80/443)

/api/readyz => {"status":"ready","postgres":"up","redis":"up"}
/login via Caddy HTTP status: 200
/metrics via Caddy HTTP status: 403 (blocked externally as configured)

$ .\scripts\backup.ps1 -ComposeFile docker-compose.prod.yml -EnvFile env.prod.smoke ...
[backup] Verified gzip backup (3919 bytes): resid_resid_20261206_161431.sql.gz
```

---

### 5. Live BFF Self-Update, Prometheus `/metrics`, Playwright (18 Checks) & Lighthouse

- **Live BFF APK Self-Update**: Uploaded real signed `app-release.apk` (`v2`, `1,577,649` bytes) through Next.js `/api/bff/app-releases` -> discovered via device HMAC `GET /v1/app/latest` -> downloaded via signed `/v1/app/download/:id?token=...` -> verified SHA-256 match (`ed393015e73c25ba0d3bf19b9687ddefd72026be06f4098ee74a5b47fd0b3def`).
- **Live Prometheus `/metrics`**: Confirmed `orders_reserved_total`, `unmatched_total`, `webhook_failed_total`, and `ingest_latency_seconds` histogram buckets + sum + count.
- **Playwright UI Sweep (9 routes × 2 themes = 18 checks)**: `/dashboard`, `/orders`, `/orders/[id]`, `/unmatched`, `/bank-patterns` (21 banks + bank packages whitelist), `/devices` (D3 telemetry modal showing `Pixel 7`), `/releases`, `/inbound`, `/audit`, plus Alert Bell popover -> `CONSOLE_ERRORS: []`, `HYDRATION_WARNINGS: []`, `PAGE_ERRORS: []`.
- **Desktop Lighthouse**:
  - `/dashboard` Light: **100 / 100 / 100 / 100** (FCP `0.2 s`, LCP `0.2 s`, TBT `70 ms`, CLS `0.004`)
  - `/dashboard` Dark: **100 / 100 / 100 / 100** (FCP `0.2 s`, LCP `0.2 s`, TBT `30 ms`, CLS `0.004`)
  - `/orders` Light: **100 / 100 / 100 / 100** (FCP `0.3 s`, LCP `0.3 s`, TBT `0 ms`, CLS `0.04`)
  - `/orders` Dark: **100 / 100 / 100 / 100** (FCP `0.3 s`, LCP `0.3 s`, TBT `0 ms`, CLS `0.04`)

---

### 6. Defects Caught & Fixed During Phase 3 Verification

1. **PowerShell UTF-8 BOM masking Android `VERSION_CODE`**: `Set-Content -Encoding UTF8` in PowerShell 5.1 wrote a BOM (`EF BB BF`) into `apps/android/version.properties`, causing Java `Properties.load()` to miss `VERSION_CODE` and fall back to `1`. Fixed both [bump-android-version.ps1](file:///d:/Project%20File/Cart/scripts/bump-android-version.ps1) (BOM-less UTF-8 write) and [apps/android/app/build.gradle.kts](file:///d:/Project%20File/Cart/apps/android/app/build.gradle.kts) (strip `\uFEFF` on read), then proved `versionCode=2` via `aapt2 dump badging`.
2. **Next.js `output: 'standalone'` Windows `EPERM` symlink failure**: Enabled `output: 'standalone'` dynamically via `NEXT_OUTPUT_STANDALONE=true` inside [apps/admin/Dockerfile](file:///d:/Project%20File/Cart/apps/admin/Dockerfile) while keeping Windows `pnpm build` clean without requiring symlink elevation.
3. **Docker build incremental `.tsbuildinfo` stale skip**: Added `**/*.tsbuildinfo` to [.dockerignore](file:///d:/Project%20File/Cart/.dockerignore) and cleared `*.tsbuildinfo` before compilation in [apps/api/Dockerfile](file:///d:/Project%20File/Cart/apps/api/Dockerfile) after catching missing `dist/common/config/env.js` on first container boot.
4. **React `#418` hydration mismatch on `/bank-patterns`**: Replaced `<p>` wrapping block `<Badge>` (`<div>`) with `<div>` in [bank-patterns/page.tsx](file:///d:/Project%20File/Cart/apps/admin/src/app/bank-patterns/page.tsx), dropping `PAGE_ERRORS` to `[]`.
5. **Win32 `Start-Process` nested quote mangling in `backup.ps1`**: Switched to direct PostgreSQL 16 `pg_dump -U ... -d ... --compress=gzip:6` args + gzip magic header verification, producing a verified compressed dump.

---

### 7. Remaining Physical-Hardware Items (Cannot Be Automated Here)

To be executed in 15 minutes using [FIELD-TEST.md](file:///d:/Project%20File/Cart/FIELD-TEST.md):
1. Physical sideload / ADB install of `app-release.apk` (`ir.resid.app`) on Android 8–15 shop handset, granting Android 13+ *Allow restricted settings* and OEM Autostart / Battery *No restrictions* (`Xiaomi/MIUI`, `Huawei/Honor`, `Samsung`).
2. Confirmation of real bank SMS shortcodes and OEM `pkg=` notification packages (rows marked `TODO_VERIFY` in [BANK-COVERAGE.md](file:///d:/Project%20File/Cart/BANK-COVERAGE.md)) against live Iranian banking transactions.
3. End-to-end real card-to-card deposit over cellular/LAN HTTPS, swipe-kill recovery timing under real OS Doze, and interactive `REQUEST_INSTALL_PACKAGES` tap during in-app `N -> N+1` APK install.

VERDICT: READY-FOR-FIELD-TEST

---

## PHASE 3.5 FIELD PREP — LAN CA HTTPS, Decision Trees, Replay & Turnkey Verification

### 1. Summary of Phase 3.5 Deliverables Implemented

- **Workstream A — LAN CA HTTPS & Owner Dev Override**:
  - [Caddyfile](file:///d:/Project%20File/Cart/Caddyfile) refactored with shared `(resid_routes)` snippet and `import /etc/caddy/certs/*.caddy` so default HTTP (`:80`), VPS auto-HTTPS domain mode, and LAN local-CA TLS (`:443`) run from one file; [docker-compose.prod.yml](file:///d:/Project%20File/Cart/docker-compose.prod.yml) mounts `./certs:/etc/caddy/certs:ro` (`.gitignore` ignores `certs/*` except `!certs/.gitkeep`).
  - [scripts/create-local-ca.ps1](file:///d:/Project%20File/Cart/scripts/create-local-ca.ps1) & [scripts/create-local-ca.sh](file:///d:/Project%20File/Cart/scripts/create-local-ca.sh) generate a 10-year `Resid Local LAN Root CA` + 2-year IP-SAN server leaf certificate (`certs/resid-local-ca.crt`, `certs/lan-server.crt`, `certs/lan-server.key`, `certs/lan-tls.caddy`) preferring Wi-Fi/Ethernet adapters (`10.242.203.156`) over VPN/virtual NICs.
  - Owner-only HTTP developer override added across DB (`devices.dev_override`, `devices.dev_override_code` in migration `0002_rich_darwin.sql`), NestJS (`pair`, `heartbeat`, `POST /v1/admin/devices/:id/dev-override/rotate`), Admin `/devices` amber badge & Detail modal, and Android Release APK (`UrlPolicy.kt`, `BaseUrlInterceptor.kt`, `AppUpdateManager.kt`, `PairingScreen.kt`, `SettingsScreen.kt`, `DiagnosticsScreen.kt`, `HeartbeatWorker.kt`).
- **Workstream B & D — Field Decision Trees, Inbound Replay & Inline Fix-It**:
  - Rewrote [FIELD-TEST.md](file:///d:/Project%20File/Cart/FIELD-TEST.md) with 14 field triage decision trees (`a`, `b`, `c`, `c2`–`c12`) in `Symptom -> Check -> Likely Cause -> Fix -> Verify` format.
  - Added `GET /v1/admin/inbound/:id/fix-context`, `POST /v1/admin/inbound/:id/replay`, `POST /v1/admin/bank-patterns/:id/samples` (`bank_patterns.verified_samples`), and inline **"رفع مشکل"** modal + verified-sample badges in Admin `/inbound` and `/bank-patterns`.
  - Added [scripts/simulate-sms.ps1](file:///d:/Project%20File/Cart/scripts/simulate-sms.ps1) to reserve a real order via merchant HMAC (`X-Api-Id` / `X-Signature`), heartbeat the seeded device, send UTF-8 Persian SMS via device HMAC (`POST /v1/ingest`), and verify `paid` order status.
- **Workstream C — 10-Second Triage & Diagnostics**:
  - Added [scripts/diagnose.mjs](file:///d:/Project%20File/Cart/scripts/diagnose.mjs) printing a one-screen health summary (API `/readyz`, Admin, Redis `PONG`, PostgreSQL devices with age & flags, 24h inbound breakdown, pending unmatched, webhook failures, unread `alerts`), exiting `1` if any critical issue exists.
  - Added `GET /v1/admin/devices/:id/diagnostics` and per-device **"کپی عیب‌یابی"** JSON bundle button (`recent_events` last 20 cached in Redis) in `/devices`, plus Android `dev_override` badge, **"کپی"** Server URL button, and `resid-logs-v<version>-<deviceId>.txt` export naming.
- **Workstream E — Security & UX Hardening**:
  - Updated device health thresholds to `<= 120s` `online`, `<= 300s` `stale` (yellow), `> 300s` `offline` (red).
  - Verified zero `DELETE` routes exist on `inbound_messages`; added audited `GET /v1/admin/inbound/:id/raw` (`inbound.raw_export`).
  - Enforced pairing brute-force protection (`5/min` token-bucket rate limit + `20 failures/hr` lockout per IP and merchant) and distinct `problem+json` error codes (`PAIRING_CODE_EXPIRED`, `PAIRING_CODE_UNKNOWN`, `DEVICE_DISABLED`, `PAIRING_LOCKED`, `INVALID_DEV_OVERRIDE_CODE`), mapped cleanly in `PairingErrorMapper.kt`.
  - Added Admin **"مرا به خاطر بسپار (۳۰ روز)"** (`remember_me`, `Max-Age=2592000` refresh cookie) + `auth.login` / `auth.login_failed` audit logging with IP and `User-Agent`.
  - Added strict Android `UrlPolicy.kt` blocking cleartext `http://` in Release unless `devOverrideEnabled && code.length == 32 && isPrivateLanHost(host)` and `<certificates src="user" />` CA trust in `network_security_config.xml`.
- **Workstream F — Consolidated Entry Documentation**:
  - Added [GETTING-STARTED.md](file:///d:/Project%20File/Cart/GETTING-STARTED.md) (Paths A/B/C) and updated [README.md](file:///d:/Project%20File/Cart/README.md), [FIELD-TEST.md](file:///d:/Project%20File/Cart/FIELD-TEST.md), [PHASE-3-READY.md](file:///d:/Project%20File/Cart/PHASE-3-READY.md), [PRODUCTION-DEPLOY.md](file:///d:/Project%20File/Cart/PRODUCTION-DEPLOY.md), and [BANK-COVERAGE.md](file:///d:/Project%20File/Cart/BANK-COVERAGE.md).

---

### 2. G1–G6 Verification Results (Observed Outputs)

- **G1 — Monorepo Build, Typecheck, Lint, Unit & Integration Suites (`task-2774`)**:
  - `pnpm build`: 4/4 packages passed.
  - `pnpm typecheck`: 6/6 packages passed.
  - `pnpm lint`: 6/6 packages passed (0 errors, 0 warnings).
  - `pnpm test`: 10 unit test files, **58/58 tests passed** (`auth.service.spec.ts`, `devices.service.spec.ts`, `ingest.service.spec.ts`, `bank-coverage.spec.ts`, etc.).
  - `pnpm test:integration`: **14/14 Testcontainers integration tests passed** (0 failed, 0 skipped).
  - `pnpm --filter @resid/api exec tsx ../../scripts/test-bank-samples.ts`: **21/21 banks, 63/63 credit samples + 21 debit guards passed**.
  - `pnpm openapi:export`: OpenAPI schema (`packages/shared/openapi.json`) and generated client updated cleanly.

- **G2 — Android Unit Tests, Build Variants & Permissions (`task-2713`)**:
  - `gradlew.bat testDebugUnitTest assembleDebug assembleRelease`: `BUILD SUCCESSFUL in 3m 56s` (`AppUpdatePolicyTest` 3, `CryptoUtilsTest` 3, `ManifestPermissionsTest` 2, `PairingErrorMapperTest` 1, `UrlPolicyTest` 4 -> **13/13 unit tests passed, 0 skipped**).
  - Signed Release APK: `D:\Project File\Cart\apps\android\app\build\outputs\apk\release\app-release.apk` (`1,594,053` bytes, SHA-256 `4EE46F99D9DD16DE4AC1DE6FB2521622226DE2B1427A5C75C732F14EB0E57AFC`).
  - `aapt2 dump permissions`: exact 11 allowlisted permissions (`android.permission.RECEIVE_SMS` present, `READ_SMS` **absent**).

- **A3 — Live Caddy Production Stack in LAN CA HTTPS Mode (`10.242.203.156`)**:
  - All 5 compose services (`postgres`, `redis`, `api`, `admin`, `caddy`) started healthy:
    - `curl.exe -sSk https://10.242.203.156/api/readyz` -> `{"status":"ready","postgres":"up","redis":"up"}`
    - `curl.exe -sS --ssl-no-revoke --cacert certs\resid-local-ca.crt https://10.242.203.156/api/readyz` -> `{"status":"ready","postgres":"up","redis":"up"}`
    - `NODE_EXTRA_CA_CERTS=certs\resid-local-ca.crt node -e "fetch('https://10.242.203.156/api/readyz')..."` -> `HTTP 200 {"status":"ready","postgres":"up","redis":"up"}`
    - `curl.exe -sSI --ssl-no-revoke --cacert certs\resid-local-ca.crt https://10.242.203.156/login` -> `HTTP/1.1 200 OK`
  - *(Note: Non-elevated unattended `certutil -user -addstore Root` triggers an interactive Windows Desktop confirmation modal, so automated `--skipStoreTrust` verification used explicit `--cacert certs\resid-local-ca.crt` + `NODE_EXTRA_CA_CERTS`, while interactive workstation operators approve the single prompt during `create-local-ca.ps1`.)*

- **G3 & G4 — Live Triage (`diagnose.mjs`), `simulate-sms.ps1`, Webhook Echo & Replay (`task-2923`)**:
  - `diagnose.mjs` (pre-heartbeat / unread critical alert state): exited **`1`** accurately (`[CRIT] [device_offline]`, `[CRIT] [webhook_failing]`).
  - `simulate-sms.ps1 -Bank melli`:
    - Created Order `60d9fd7d-82a6-46e5-8fa5-6c14feced62a` (`base=20000 unique_total=20163 Rial`).
    - Ingested signed SMS -> `{"accepted":true,"dedupe":false,"match":true,"inbound_id":"0a7447df-3830-4c58-b44b-23f6b5668128","match_status":"matched","order_id":"60d9fd7d-82a6-46e5-8fa5-6c14feced62a"}`.
    - Order verified: `status=paid paid_at=2026-12-06T22:51:31.774Z`.
    - Local webhook echo receiver (`127.0.0.1:4010/webhook`) returned `200 OK` with `x-resid-event: order.paid`, `x-resid-timestamp: 1796597491`, and `x-resid-signature: sha256=10b39d812960c5b320cd67e77eec346a5a58f97bd4e24543a5af6ddeda24bc9b`.
  - `simulate-sms.ps1 -Bank rounded`: `match=false, match_status="unmatched"`.
  - **Inbound Replay Before/After**: Unparseable custom SMS (`5bca2e22-8c95-43c5-8f4f-d1261eff37df`) -> `match_status="invalid"` -> checked `GET /raw` + `GET /fix-context` (`fixContextPendingOrders=1`) -> added matching temporary pattern -> `POST /v1/admin/inbound/:id/replay` -> `{"replayed":true,"already_matched":false,"match":true,"match_status":"matched","order_id":"0478ee55-c67b-4cc0-a77b-d8693db14a2e","parsed":{"bankCode":"melli","amountRial":37596,"cardLast4":"1234",...}}` (temporary pattern removed afterward).
  - **E5 Remember-Me & Login Audit**: Checked `resid_refresh_token` `Max-Age=2592000` (`30d`) on `remember_me=true`, plus `audit_log` rows for both `auth.login` (`remember_me: true`, `user_agent`) and `auth.login_failed` (`reason: invalid_password`, `user_agent`).
  - Final `node scripts/diagnose.mjs` (post-heartbeat & alert ack): `Devices (1): [OK] ... [online] | hb=1m 32s ago notif=on bat=95% net=wifi`, `Unread Alerts (0): [OK] None`, **`SUMMARY: Healthy with warnings (exit 0)`**.

- **G5 — Playwright Sweep & Desktop Lighthouse (`task-2923`)**:
  - Playwright Chromium swept all 8 routes in Light + Dark (`routesSwept: 16`, opened Fix-It modal on `/inbound` & Detail modal on `/devices`): `consoleErrors: []`, `pageErrors: []`, `failedBffs: []`.
  - Desktop Lighthouse (`onlyCategories: performance, accessibility, best-practices, seo`):
    - `/dashboard`: **91 / 100 / 100 / 100**
    - `/orders`: **99 / 100 / 100 / 100**

---

### 3. Real Bugs Caught & Fixed During Phase 3.5 Verification

1. **Caddy SNI-less IPv4 TLS failure**: Binding `https://10.242.203.156` in `lan-tls.caddy` caused TLS alert 80 because RFC 6066 clients (Android/Chrome/curl) omit SNI on literal IP connections. Switched `create-local-ca.{ps1,sh}` to generate a `:443` Caddy block with custom `tls lan-server.crt lan-server.key`, resolving handshakes immediately.
2. **`create-local-ca.ps1` VPN adapter, `-DnsName` conflict & OpenSSL self-truncation**: Excluded `W-UI|VPN|WireGuard|Wintun` adapters (selecting Wi-Fi `10.242.203.156` over VPN `10.88.0.110`), removed conflicting `-DnsName` alongside IP SAN `-TextExtension`, separated temporary OpenSSL `-in`/`-out` file paths so `lan-server.key` is never zero-byte, and added `-SkipStoreTrust` to avoid unattended modal hangs in `CurrentUser\Root`.
3. **`scripts/diagnose.mjs` schema & readiness drift**: Updated `/readyz` check for `{ status: 'ready' }` alongside `{ status: 'ok' }` and fixed the unread-alerts SQL query from `alert_logs` to `alerts`.
4. **`scripts/simulate-sms.ps1` merchant HMAC & order response shape**: Updated `POST /v1/orders` & `GET /v1/orders/:id` calls to compute `X-Api-Id` / `X-Timestamp` / `X-Signature` (matching `MerchantHmacGuard`), and unwrapped `{ order: { status, paid_at } }` properly.
5. **Android `network_security_config.xml` + `AppUpdateManager` gap**: Enabled `<certificates src="user" />` for local CA installs while routing both `BaseUrlInterceptor` and `AppUpdateManager` through `UrlPolicy.assertAllowedOrThrow` so Release rejects all non-private/non-overridden HTTP.

---

### 4. Remaining Physical-Phone Items (Human 15-Min Field Test)

Run [GETTING-STARTED.md](file:///d:/Project%20File/Cart/GETTING-STARTED.md) (Path B recommended) + [FIELD-TEST.md](file:///d:/Project%20File/Cart/FIELD-TEST.md):
1. Push/install `certs/resid-local-ca.crt` onto the physical phone (*Settings -> Security -> Encryption & credentials -> Install a certificate -> CA certificate*) if using Path B LAN HTTPS, or enter the 32-char owner `dev_override_code` from `/devices` Detail modal on the owner's test phone.
2. Install `app-release.apk` (`ir.resid.app`), pair with 8-digit code, grant `RECEIVE_SMS` + Android 13+ *Allow restricted settings* notification listener access + OEM battery exemptions.
3. Transfer an exact reserved Rial payment using a live Iranian card, confirm bank SMS/notification matches into `paid`, test Recents swipe-kill survival for >2 minutes, and verify `TODO_VERIFY` bank sender IDs directly via `/inbound` Fix-It.

VERDICT: FIELD-KIT-READY

---

## PHASE 4 — Emulator E2E, Security Audit, Code Quality & CI Gate

### Summary of Deliverables
- **Emulator E2E Report**: [EMULATOR-TEST-REPORT.md](file:///d:/Project%20File/Cart/EMULATOR-TEST-REPORT.md) (`A1–A12` executed on `ResidTest` AVD API 34 against `http://10.0.2.2:3001`, standalone `:bank-notif-test` helper module, `D8` 9-route 0-error Admin CDP sweep, `D9` 17,201-line logcat audit, 16 screenshots in `docs/screenshots/emulator/`).
- **Security Audit Report**: [SECURITY-AUDIT.md](file:///d:/Project%20File/Cart/SECURITY-AUDIT.md) (`B1` ReDoS fix + `bank-parser.spec.ts`, `B6` APK magic bytes + single-use tokens, `D10` RFC 7807 JSON error filter, `B10` live Caddy TLS security headers / `/metrics` `403` / CORS enforcement, 11-permission Android allowlist verified without `READ_SMS`, `pnpm audit` `0` vulnerabilities).
- **Code Quality Report**: [CODE-QUALITY-REPORT.md](file:///d:/Project%20File/Cart/CODE-QUALITY-REPORT.md) (`packages/eslint-config/nest.mjs` complexity/boundary enforcement, `0` `eslint-disable`, `0` `GlobalScope`, `knip` 0 issues, `jscpd` `2.76%` total / `2.8%` TS duplication, V8 >=82.5% branches and >=93.7% lines across core services/processors).
- **Bug Log**: [BUG-LOG.md](file:///d:/Project%20File/Cart/BUG-LOG.md) (detailed root causes and regression tests for `kotlinx.serialization` `explicitNulls`, `redos-detector` unanchored false positives, 50-parallel reservation contention, Jalali `1403/12/30` leap boundary, webhook/worker locking, and `verify-all.ps1` `tsx` runner resolution).

### Authoritative Final Gate ([scripts/verify-all.ps1](file:///d:/Project%20File/Cart/scripts/verify-all.ps1))
- `pnpm lint`: `6/6` packages passed (`0` errors, `0` warnings).
- `pnpm typecheck`: `6/6` packages passed (`0` errors).
- `pnpm --filter @resid/admin test`: `1/1` file, `3/3` passed.
- `pnpm --filter @resid/api` unit + V8 coverage: `13/13` files, `71/71` passed.
- `pnpm --filter @resid/api test:integration`: `1/1` file, `21/21` Testcontainers integration tests passed (`0` skipped).
- Bank corpus (`@resid/db exec tsx ../../scripts/test-bank-samples.ts`): `21/21` banks, `63/63` credit samples passed.
- `pnpm audit --audit-level=high`: `No known vulnerabilities found`.
- `jscpd apps/api/src --threshold 5`: `2.76%` total duplication (`35` clones).
- `knip --workspace apps/api`: exited `0` (`0` issues).
- `pnpm build`: `4/4` workspace builds passed (`Next.js 15.5.29` built 16/16 static routes).
- Android `:app:testDebugUnitTest :app:assembleDebug :bank-notif-test:assembleDebug :app:assembleRelease`: `24/24` Android unit tests passed (`0` skipped), `RECEIVE_SMS` present & `READ_SMS` absent in debug & release APKs (`aapt2`), `0` `banknotifier`/`BankNotifReceiver` entries in release APK, signed release APK verified by `apksigner`.

VERDICT: EMULATOR-VERIFIED


## PHASE 5 — Integration Layer (Checkout App, Payment Links, Outbox Webhooks, SDKs & Docs)

### 1. Architecture Additions
- **Public Checkout App (`apps/checkout`, `:3002`, Next.js 15 App Router)**: Standalone RTL-first Persian checkout UI (`?lang=en` LTR switch), self-hosted Vazirmatn WOFF2 fonts, `prefers-color-scheme` light/dark support, zero external CDN requests, no-JS SSR first paint + `<noscript>` fallback, lazy-loaded dynamic QR modal (`qrcode` reused) & bank app launcher sheet (`intent://` / iOS schemes / web fallback), 25s long-poll status updates (`/api/poll/[id]`), `/p/[id]` + guarded `/p/[id]/success` & `/p/[id]/expired` & `/docs` & static `/api-reference.html`.
- **Payment Links & Transactional Outbox (`apps/api`, `packages/db`, `packages/shared`)**:
  - Migration `packages/db/drizzle/0004_modern_black_bolt.sql`: `payment_links` (`public_id` 24-char Base62 CSPRNG token), `webhook_endpoints`, immutable `events` outbox, encrypted 16-digit PAN (`cards.card_number_encrypted`), and nullable/outbox columns on `webhook_deliveries`.
  - Merchant endpoints (`POST/GET /v1/payment-links`, `GET /v1/payment-links/:id`, `/status`, `/cancel`), rate-limited PII-free public endpoints (`GET /v1/public/payment-links/:id` at 30 req/min with `Cache-Control: private, no-store`, `/poll` Redis pub/sub long-poll), multi-endpoint webhook CRUD + `/test` (`POST/GET/PATCH/DELETE /v1/webhooks`, `POST /v1/webhooks/:id/test`), outbox event list + `/replay` (`GET /v1/events`, `POST /v1/events/:id/replay`), and env-gated audit-logged sandbox simulation (`ALLOW_SIMULATE_PAYMENT=true` `POST /v1/admin/payment-links/:id/simulate`).
  - Outbox webhook signing (`HMAC-SHA256("${timestamp}.${rawBody}", secret)` in `X-Resid-Signature: sha256=<hex>`) with 6-attempt BullMQ schedule (`[1m, 5m, 30m, 2h, 12h, 24h]`), preserving legacy `${rawBody}${timestamp}` for direct `/v1/orders`.
- **Admin UI (`apps/admin`)**: Added `/payment-links`, `/payment-links/[id]` (with sandbox simulation CTA when enabled), `/webhooks`, 3-stage `/dashboard` conversion funnel (`ایجادشده -> مشاهده‌شده -> پرداخت‌شده`), card full-PAN input, and checkout privacy/branding settings.
- **Official Zero-Dep SDKs & API Docs**:
  - `packages/sdk-ts` (`@resid/sdk`, ESM+CJS, RFC 4231 HMAC + `verifyWebhookSignature` + `verifyTelegramWebAppData` + grammY bot example).
  - `packages/sdk-py` (`resid-sdk`, Python stdlib `urllib.request`, typed client + HMAC/Telegram helpers + `python-telegram-bot` example).
  - [docs/integration.md](file:///d:/Project%20File/Cart/docs/integration.md), static `/api-reference.html`, `packages/shared/openapi.json`, and [docs/resid.postman_collection.json](file:///d:/Project%20File/Cart/docs/resid.postman_collection.json) (`110` documented paths).
- **Production Edge (`Caddyfile`, `docker-compose.prod.yml`)**: Three-host routing for `<domain>` (`admin:3000`), `pay.<domain>` (`checkout:3002`), `api.<domain>` (`api:3001`) with `X-Frame-Options: DENY` and strict CSP (`frame-ancestors 'none'`).
  - *Note*: Telegram WebView / Mini Apps allow external checkout links opened via `openLink` cleanly with `frame-ancestors 'none'`; embedding inside an `<iframe>` is intentionally blocked against clickjacking unless an operator relaxes `frame-ancestors` for a specific Telegram web origin.

### 2. Dependencies & Bundle Justification
- **Zero new external npm runtime dependencies** added: `apps/checkout` reuses `qrcode` (`^1.5.4`) already present in `pnpm-lock.yaml`; `@resid/sdk` uses Node built-in `crypto`/`fetch`; `resid-sdk` uses Python stdlib only.
- Eliminated accidental SSR/client runtime bundling of `@resid/shared` Zod schemas from `apps/checkout` formatting/bank-logo helpers, shrinking `/p/[id]` route payload from `117 kB` (`223 kB` First Load JS) down to **`10.1 kB` (`116 kB` First Load JS)**.

### 3. Live Smoke, Browser CDP, Header Sweep & Lighthouse Evidence
- **Public API & Checkout Headers (`curl -D -`)**:
  - `GET /v1/public/payment-links/:id` -> `200`, `Cache-Control: private, no-store`, `X-RateLimit-Limit: 30`, `X-RateLimit-Remaining: 29`, zero `order_id`/`merchant_id`/`device_id`/`customer_ref`.
  - `GET /p/:id` -> `200`, `Content-Security-Policy`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`, `Strict-Transport-Security: max-age=31536000; includeSubDomains`.
- **CDP Headless Chrome Checks (`0` console/page errors across checkout light/dark, `/docs`, `/api-reference.html`, and admin `/dashboard`, `/payment-links`, `/payment-links/:id`, `/webhooks`)**:
  - `390x844` light & dark RTL + `?lang=en` LTR (`document.documentElement.dir === 'ltr'`), `Vazirmatn` font loaded, countdown ticks live, `scrollWidth === clientWidth === 320` on `320x568` screens.
  - Telegram Android UA (`360x740`): all interactive buttons `>= 44px` height; clipboard puts Latin ASCII digits (`250835`, `6037997512341234`); QR modal & Bank launcher sheet open cleanly; `/p/:id/success` guarded while pending; live simulate confirms & renders paid success UI; expired link renders expired UI.
  - Screenshots captured under [docs/screenshots/](file:///d:/Project%20File/Cart/docs/screenshots/) (`checkout-mobile-light.png`, `checkout-mobile-dark.png`, `checkout-success.png`, `checkout-expired.png`, `admin-payment-links.png`, `admin-webhooks.png`).
- **Lighthouse Scores**:
  - Checkout Mobile (`/p/:id`): **Performance `96`, Accessibility `100`, Best Practices `100`, SEO `100`**.
  - Admin Desktop (`/dashboard`): **Performance `99`, Accessibility `100`, Best Practices `100`, SEO `100`**.
  - Admin Desktop (`/payment-links`): **Performance `100`, Accessibility `100`, Best Practices `100`, SEO `100`**.
- **Infra Validation**: `docker compose -f docker-compose.prod.yml config --quiet` (`0`) and `caddy validate --config /etc/caddy/Caddyfile` (`0`).

### 4. Final Monorepo Gate ([scripts/verify-all.ps1](file:///d:/Project%20File/Cart/scripts/verify-all.ps1))
- `pnpm lint`: `8/8` packages passed (`0` errors, `0` warnings).
- `pnpm typecheck`: `8/8` packages passed (`0` errors).
- `pnpm --filter @resid/admin test`: `1/1` file, `3/3` passed.
- `pnpm --filter @resid/sdk test`: `5/5` passed (`0` failed, `0` skipped — RFC 4231 vectors, outbox webhook signing, `verifyTelegramWebAppData`, live client ESM+CJS).
- `python -m pytest packages/sdk-py/tests -v`: `4/4` passed (`0` failed, `0` skipped).
- `pnpm --filter @resid/api` unit + V8 coverage: `14/14` files, `75/75` passed.
- `pnpm --filter @resid/api test:integration`: `2/2` files, `25/25` Testcontainers Postgres + Redis tests passed (`0` skipped, `0` failed; `21` core + `4` Phase 5 payment-links/outbox/poll/rate-limit/simulate specs).
- Bank parser 21-bank corpus check: `21/21` banks, `63/63` credit samples passed.
- `pnpm audit --audit-level=high`: `No known vulnerabilities found`.
- `jscpd apps/api/src --threshold 5`: `2.98%` total duplication / `3.01%` TypeScript (`47` clones).
- `knip --workspace apps/api`: exited `0` (`0` issues).
- Source hygiene (`apps/api/src`, `apps/admin/src`, `apps/checkout/src`, `packages`, Android): `0` `eslint-disable`, `0` `GlobalScope`, `0` SDK secret leaks, `0` private keys.
- `pnpm build`: `8/8` monorepo scope (`6/6` buildable packages) passed.
- Android `:app:testDebugUnitTest :app:assembleDebug :bank-notif-test:assembleDebug :app:assembleRelease`: `24/24` passed (`0` failed, `0` skipped), `RECEIVE_SMS` present & `READ_SMS` absent, `0` test notifier entries in release APK, signed release APK verified by `apksigner`.

VERDICT: INTEGRATION-READY


---

## PHASE 6 — Server Kit (`install.sh` + `resid.sh`) & Private GitHub Push

### 1. Server Kit Summary
- **`install.sh`** (repo root, LF): One-command interactive (`w-ui` Manual vs Automatic) & scriptable installer supporting `--repo`, `--branch`, `--domain` (`NAME`, `api.NAME`, `pay.NAME` with `domain_points_here` DNS check), `--email`, `--ip-cert` (6-day Let's Encrypt IP cert before Caddy with 6h `/opt/resid/renew-cert.sh` + `resid-cert-renew.timer` and clean `selfsigned` fallback), `--self-signed`, `--no-tls`, `--admin-email`, `--admin-password`, `--db-password`, `--telegram-token`, `--telegram-chat`, `--simulate-payments`, `-y/--yes`, `--uninstall`, `--purge`, `--local`, `-h/--help`. Reads interactive input from `/dev/tty` (fd 3) so `bash <(curl ...)` works safely.
- **`resid.sh`** (repo root, LF -> `/usr/local/bin/resid`): `w-ui` boxed control menu + CLI subcommands (`start`, `stop`, `restart`, `status`, `logs [svc]`, `health`, `settings`, `backup`, `restore FILE`, `backups`, `reset-admin`, `cert [status|renew]`, `telegram`, `update [--local]`, `update-menu`, `install`, `uninstall`).
- **Supporting fixes caught & verified**: Added `RESET_ADMIN_PASSWORD=true` support in [seed.ts](file:///d:/Project%20File/Cart/packages/db/src/seed.ts), updated [apps/api/Dockerfile](file:///d:/Project%20File/Cart/apps/api/Dockerfile) / [apps/admin/Dockerfile](file:///d:/Project%20File/Cart/apps/admin/Dockerfile) / [apps/checkout/Dockerfile](file:///d:/Project%20File/Cart/apps/checkout/Dockerfile) (all workspace `package.json` files + `npm install -g pnpm@12.26.0`), fixed single-host `/_next/*` static routing (`handle_response @not_found`) in [Caddyfile](file:///d:/Project%20File/Cart/Caddyfile) and `default_sni` + IP/localhost SAN in generated Caddyfiles, added [LICENSE](file:///d:/Project%20File/Cart/LICENSE) (MIT), [.gitattributes](file:///d:/Project%20File/Cart/.gitattributes), and [.gitignore](file:///d:/Project%20File/Cart/.gitignore) runtime exclusions.

### 2. Docker-in-Docker Sandbox Verification (`ubuntu:24.04` + `docker:27-dind`)
- **`T1`**: `bash -n install.sh && bash -n resid.sh` -> exited `0`.
- **`T2`**: `shellcheck install.sh resid.sh` (`0.11.0`) -> exited `0` (`0` errors, `0` warnings).
- **`T3`**: `install.sh --uninstall` on clean Ubuntu 24.04 without `/opt/resid` -> `[  OK ] Resid is not installed (/opt/resid does not exist). Nothing to remove.` (`exit 0`).
- **`T4`**: `install.sh -y --self-signed --simulate-payments --local /src/resid` -> 6/6 containers up & healthy (`postgres`, `redis`, `api`, `admin`, `checkout`, `caddy`), `/api/readyz` returned `200 OK` (`{"status":"ready","postgres":"up","redis":"up"}`), seed succeeded, `/usr/local/bin/resid` (`-rwxr-xr-x`), `.env.prod` & `install-result.env` (`-rw-------` mode `600`).
- **`T5`**: `resid health` (`6/6` containers, `/api/readyz 200 OK`, `pg_isready OK`, `redis PING -> PONG`, Caddy cert expiry, ended with `See admin panel: /devices, /unmatched, /webhooks`), `resid status`, `resid backup` (`10448` bytes `.sql.gz`), `resid settings` all verified.
- **`T6`**: `resid restore` took pre-restore safety backup (`safety_resid_*.sql.gz`), stopped writers, restored SQL cleanly, brought stack back up healthy (`/api/readyz` `200 OK`).
- **`T7`**: Re-running `install.sh -y --self-signed` upgraded in place with `0` prompts; `diff -s` & `sha256sum` confirmed `.env.prod` and `APP_ENCRYPTION_KEY` byte-for-byte unchanged (`790b2d82...`).
- **`T8`**: Simulated upstream commit (`a40887b`) pulled via `resid update`, containers rebuilt/restarted healthy (`/api/readyz 200`), `.env.prod` SHA-256 unchanged.
- **`T9`**: Created payment link (`jmrDCKhYwgC4ik9TRDxW1hbV`, `total_amount_rial: 351608`) via Merchant HMAC over `https://127.0.0.1/api/v1/payment-links`, verified `GET https://127.0.0.1/p/jmrDCKhYwgC4ik9TRDxW1hbV` returned `HTTP/2 200` (`21754` bytes HTML with strict security headers). DinD sandbox torn down cleanly afterward.

### 3. Private GitHub Push
- Pre-push hygiene: `.env`, `.env.prod`, `install-result.env`, `docker-compose.override.yml`, `*.jks`, `keystore.properties`, `certs/*`, `backups/`, `__pycache__/` verified ignored via `git check-ignore -v`; secret scan (`tracked files` + `git log -p`) returned `0` hits.
- Remote created & pushed cleanly: `https://github.com/AbolfazlTafakori/resid` (`visibility: PRIVATE`, `isPrivate: true`, branch `main`).

VERDICT: KIT-READY-AND-PUSHED


---

## PHASE 7 — Multi-Merchant Productization, Branding, Plans, Settlement & Public APK

### 1. Architecture & Multi-Merchant Hardening Summary
- **Role-Based Auth & Single TenancyGuard (`apps/api`, `apps/admin`)**:
  - `users.role` (`'owner' | 'merchant'`) added in schema & migration `0005_black_zodiak.sql`; `RolesGuard` enforces `role !== 'merchant'` on `/v1/admin/*`; single authoritative `TenancyGuard` enforces `users.role === 'merchant'` + single active membership + anti-IDOR query/body rejection across every `/v1/merchant/*` endpoint (`3` modular controllers: `merchant-portal`, `merchant-portal-ops`, `merchant-portal-resources`).
  - No-email merchant onboarding in Owner `/merchants/[id]/users`: one-time generated temporary password (with reset/resend + disable/enable) triggering mandatory `/first-setup` password change + TOTP enrollment.
- **Self-Service Merchant Panel (`/panel/*`)**:
  - Built inside `apps/admin` using `MerchantShell` restricted strictly to the 11 sidebar sections (`/panel`, `/panel/orders`, `/panel/inbound`, `/panel/unmatched`, `/panel/cards`, `/panel/devices`, `/panel/webhooks`, `/panel/api-keys`, `/panel/brand`, `/panel/settings`, `/panel/download`) plus `/panel/login`; `AdminShell` and `MerchantShell` cross-redirect cleanly without hook ordering errors.
- **Brand Profile, Live Preview & Signed Return Callbacks (`@resid/sdk`, `resid-sdk`, `apps/checkout`)**:
  - `merchant_brands` + logo upload (`PNG/SVG/WebP <= 500 KB`, SVG script/XSS sanitizer) served immutable at `/brand/<merchant_id>/logo.<ext>`, wired into `/p/[id]` CSS tokens (`--brand-accent`, `--brand-bg`, `--brand-radius`, `--brand-font-scale`, WCAG text contrast) and `/panel/brand` live `<iframe src="/p/preview?...">`.
  - Signed return URL helper (`order_ref=...&status=...&total_rial=...&sig=HMAC-SHA256`) added to API checkout response, `@resid/sdk` (`buildReturnUrl`/`verifyReturnSig`), and `resid-sdk` (`build_return_url`/`verify_return_sig`).
- **Plans, Reporting Fees, `paid_review`, Settlement & Public APK (`apps/api`, `apps/checkout`, `apps/android`)**:
  - `plans` (`starter` 2.0%, `business` 1.5%, `enterprise` 1.0%) + integer half-up `fee_rial` & `net_rial` on `orders`, `'paid_review'` state + `payment_link.paid_review` webhook when exceeding `auto_confirm_limit_rial`, Owner `/plans`, `/settlement` (+ CSV), `/sender-proposals` review queue, and Merchant `propose-sender` workflow.
  - Public `/dl/latest.json`, `/dl/latest.apk` (`302`), `/dl/<version>/resid.apk` (`404` on traversal) + SSR `/download` page on `apps/checkout` (`107 kB` First Load JS) and `/panel/download`.

### 2. Android Release v1.0.2 (`VERSION_CODE=3`)
- Bumped via [bump-android-version.ps1](file:///d:/Project%20File/Cart/scripts/bump-android-version.ps1) -> `VERSION_CODE=3 VERSION_NAME=1.0.2`.
- Signed release APK SHA-256: `a4f9f87ecd51c4fbe03ff4a31b9a22ffb3b6828b25263a2fee37a73d6a434eb0` (`1,594,573` bytes), published locally and verified over `GET /dl/latest.json`, `GET /dl/latest.apk` (`302 -> /dl/1.0.2/resid.apk`), and `GET /dl/1.0.2/resid.apk` (`200 OK`, `X-Apk-Sha256` exact match).

### 3. Live Chrome CDP, Security & Lighthouse Verification
- **Playwright / Chrome CDP Live Stack Sweep (`0` console/page/5xx errors across all routes)**:
  - All `11` `/panel/*` merchant pages + `/panel/brand` preview `<iframe>` + `/panel/download` QR/SHA verified in RTL (`panelErrors: []`).
  - Owner UI guard verified: merchant sessions hitting `/merchants`, `/bank-patterns`, `/releases`, `/audit` cleanly redirect to `/panel`.
  - Branded checkout `/p/[id]` (`--brand-accent: #1d4ed8`, PNG logo), `/download`, and owner `/dashboard`, `/plans`, `/settlement`, `/sender-proposals`, `/merchants/[id]/users` verified (`checkoutErrors: []`, `ownerErrors: []`).
- **Lighthouse Scores (Production Builds)**:
  - **Desktop `/panel`**: Performance `98`, Accessibility `92`, Best Practices `96`, SEO `100`
  - **Mobile `/download`**: Performance `98`, Accessibility `100`, Best Practices `100`, SEO `100`
  - **Mobile Branded `/p/[id]`**: Performance `96`, Accessibility `96`, Best Practices `100`, SEO `100`
- **Infra & Docs**: `shellcheck install.sh resid.sh` exited `0`, `docker compose -f docker-compose.prod.yml config --quiet` exited `0`, `openapi:export` updated `188` documented endpoints, and [docs/merchant-guide.md](file:///d:/Project%20File/Cart/docs/merchant-guide.md) + [docs/integration.md](file:///d:/Project%20File/Cart/docs/integration.md) + [README.md](file:///d:/Project%20File/Cart/README.md) published.

### 4. Final Monorepo Gate ([scripts/verify-all.ps1](file:///d:/Project%20File/Cart/scripts/verify-all.ps1))
- `pnpm lint`: `8/8` packages passed (`0` errors, `0` warnings).
- `pnpm typecheck`: `8/8` packages passed (`0` errors).
- `@resid/admin test`: `1/1` file, `3/3` passed.
- `@resid/sdk test`: `6/6` passed (`0` failed, `0` skipped — includes `buildReturnUrl` & `verifyReturnSig`).
- `python -m pytest packages/sdk-py/tests -v`: `5/5` passed (`0` failed, `0` skipped — includes `build_return_url` & `verify_return_sig`).
- `@resid/api` unit + V8 coverage: `15/15` files, `81/81` passed.
- `@resid/api test:integration`: `3/3` files, `29/29` Testcontainers PG+Redis tests passed (`21/21` `payment-flow`, `4/4` `payment-links`, `4/4` `phase7-multi-merchant` F1–F4, `0` skipped, `0` failed).
- Bank parser 21-bank corpus check: `21/21` banks, `63/63` credit samples passed.
- `pnpm audit --audit-level=high`: `No known vulnerabilities found`.
- `jscpd apps/api/src --threshold 5`: `3.04%` total (`3.06%` TypeScript, `61` clones).
- `knip --workspace apps/api`: exited `0`.
- Source hygiene: `0` `eslint-disable`, `0` `GlobalScope`, `0` SDK secret leaks, `0` private keys.
- `pnpm build`: `8/8` scope (`6/6` buildable packages) passed.
- Android `:app:testDebugUnitTest :app:assembleDebug :bank-notif-test:assembleDebug :app:assembleRelease`: `24/24` passed (`0` failed, `0` skipped), `RECEIVE_SMS` present & `READ_SMS` absent, `0` test notifier classes in `app-release.apk`, signed release APK verified by `apksigner`.

VERDICT: PRODUCT-READY
