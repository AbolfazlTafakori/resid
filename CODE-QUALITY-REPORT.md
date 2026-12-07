# Resid — Phase 4 Code Quality Report (`CODE-QUALITY-REPORT.md`)

**Verification Script**: [`scripts/verify-all.ps1`](file:///d:/Project%20File/Cart/scripts/verify-all.ps1) (`Command exited with code 0`, `ALL VERIFICATION GATES PASSED`).

---

## 1. Static Analysis, Architecture & Hygiene Standards

Standards are documented in [CONTRIBUTING.md](file:///d:/Project%20File/Cart/CONTRIBUTING.md) and enforced mechanically in [`packages/eslint-config/nest.mjs`](file:///d:/Project%20File/Cart/packages/eslint-config/nest.mjs) and Gradle Kotlin compiler flags:

- **Complexity & Function Limits (`packages/eslint-config/nest.mjs`)**:
  - `complexity: ['error', 12]`
  - `'max-lines-per-function': ['error', { max: 60, skipBlankLines: true, skipComments: true }]`
  - `'max-depth': ['error', 4]`
  - `'max-params': ['error', 5]`
  - `'@typescript-eslint/no-non-null-assertion': 'error'`
- **Modular Monolith Boundaries (`src/modules/**/*.ts`)**: ESLint `no-restricted-imports` forbids cross-module imports of `../*/*.repository`, `../*/*.dto`, `../*/*.controller`, and `../../worker/*.processor`, forcing inter-module collaboration through exported public services.
- **Zero Suppressions / Zero Unmanaged Coroutines**: `verify-all.ps1` verifies `0` `eslint-disable` comments across TS/JS sources and `0` `GlobalScope` references across `apps/android/app/src/main`.
- **Android Compiler Strictness**: Both [`:app`](file:///d:/Project%20File/Cart/apps/android/app/build.gradle.kts) and [`:bank-notif-test`](file:///d:/Project%20File/Cart/apps/android/bank-notif-test/build.gradle.kts) enable `allWarningsAsErrors = true`.
- **Branded Money Type**: Money-critical backend code uses branded `type Rial`, `toRial()`, and `addRial()` from `@resid/shared` (`bank-parser.ts`, `orders`, `ingest`, tests).

---

## 2. Shared Helpers & Duplication Removal

Common patterns across NestJS repositories, services, and workers were extracted into focused helpers in `apps/api/src/common/` and `apps/api/src/worker/`:

- [`apps/api/src/common/db/pagination.util.ts`](file:///d:/Project%20File/Cart/apps/api/src/common/db/pagination.util.ts): `combineConditions`, `resolvePagination`, `executePaginatedQuery`
- [`apps/api/src/common/orders/order-paid-webhook.util.ts`](file:///d:/Project%20File/Cart/apps/api/src/common/orders/order-paid-webhook.util.ts): `buildOrderPaidWebhookPayload` shared by automatic ingest matching, Fix-It replay, and manual unmatched confirmation
- [`apps/api/src/common/guards/hmac-guard.helper.ts`](file:///d:/Project%20File/Cart/apps/api/src/common/guards/hmac-guard.helper.ts): `enforceRateLimitBucket`, `readMerchantHmacHeaders`, `readDeviceHmacHeaders`
- [`apps/api/src/modules/orders/orders-summary.helper.ts`](file:///d:/Project%20File/Cart/apps/api/src/modules/orders/orders-summary.helper.ts), [`apps/api/src/worker/order-effects.service.ts`](file:///d:/Project%20File/Cart/apps/api/src/worker/order-effects.service.ts), and [`apps/api/src/worker/worker-processors.service.ts`](file:///d:/Project%20File/Cart/apps/api/src/worker/worker-processors.service.ts)

### Tool Outputs (`verify-all.ps1`)
- **`pnpm lint`** (`turbo run lint`): `6 successful, 6 total` packages, **0 errors, 0 warnings**.
- **`pnpm typecheck`** (`turbo run typecheck`): `6 successful, 6 total` packages, **0 errors**.
- **`pnpm build`** (`turbo run build`): `4 successful, 4 total` (`@resid/shared`, `@resid/db`, `@resid/api`, `@resid/admin` Next.js 15.5.29 — 16/16 static routes built cleanly).
- **`jscpd apps/api/src --threshold 5`**:
  - `typescript`: `111` files, `12,979` lines, `35` clones, `363 (2.8%)` duplicated lines (`2.88%` tokens)
  - `Total`: `126` files, `13,139` lines, `35` clones, **`2.76%` duplicated lines** (under 5% gate threshold)
- **`knip --workspace apps/api`** (configured via [`knip.json`](file:///d:/Project%20File/Cart/knip.json)): Exited `0` (**0 unused files, dependencies, or exports**).

---

## 3. Test Execution & V8 Coverage Summary

All checks below ran cleanly inside the final [`scripts/verify-all.ps1`](file:///d:/Project%20File/Cart/scripts/verify-all.ps1) execution:

| Suite | Scope & Outcome |
| :--- | :--- |
| **`@resid/admin` Unit (`vitest`)** | `1 passed (1)` file, **`3 passed (3)`** ([jalali-date.spec.ts](file:///d:/Project%20File/Cart/apps/admin/test/jalali-date.spec.ts)) |
| **`@resid/api` Unit (`vitest --coverage`)** | `13 passed (13)` files, **`71 passed (71)`**, `0 skipped`, `0 failed` |
| **`@resid/api` Integration (`Testcontainers`)** | `1 passed (1)` file ([payment-flow.integration.spec.ts](file:///d:/Project%20File/Cart/apps/api/test/integration/payment-flow.integration.spec.ts)), **`21 passed (21)`**, `0 skipped`, `0 failed` |
| **Bank Corpus (`test-bank-samples.ts`)** | `21/21` Iranian banks, **`63/63`** credit samples + debit guards passed |
| **Android Unit (`:app:testDebugUnitTest`)** | `5` suites, **`24 passed (24)`**, `0 failed`, `0 skipped` (`AppUpdatePolicyTest` 5, `CryptoUtilsTest` 6, `ManifestPermissionsTest` 2, `PairingErrorMapperTest` 4, `UrlPolicyTest` 7) |

### Core Service & Worker V8 Coverage (`apps/api/vitest.config.ts`)

| Module / File | % Stmts | % Branch | % Funcs | % Lines |
| :--- | :---: | :---: | :---: | :---: |
| `modules/auth/auth.service.ts` | `97.10%` | `84.69%` | `100.00%` | `97.05%` |
| `modules/devices/devices.service.ts` | `93.42%` | `85.29%` | `100.00%` | `93.70%` |
| `modules/ingest/ingest.service.ts` | `100.00%` | `87.50%` | `100.00%` | `100.00%` |
| `modules/orders/orders.service.ts` | `95.32%` | `82.53%` | `95.45%` | `96.90%` |
| `modules/unmatched/unmatched.service.ts` | `98.59%` | `93.18%` | `93.75%` | `100.00%` |
| `modules/webhooks/webhooks.service.ts` | `100.00%` | `100.00%` | `100.00%` | `100.00%` |
| `worker/order-effects.service.ts` | `87.50%` | `100.00%` | `70.00%` | `94.73%` |
| `worker/order-expiry.processor.ts` | `95.74%` | `93.10%` | `83.33%` | `100.00%` |
| `worker/webhook-delivery.processor.ts` | `100.00%` | `83.33%` | `100.00%` | `100.00%` |
| **Overall V8 `All files`** | `58.82%` | `52.77%` | `54.13%` | `59.21%` |
