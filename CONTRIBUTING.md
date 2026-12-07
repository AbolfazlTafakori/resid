# Contributing to Resid

Engineering standards for the **Resid** card-to-card payment confirmation gateway monorepo.

## Architecture & Module Boundaries

- **Modular Monolith (`apps/api/src/modules/*`)**: Each domain module encapsulates its own controller, DTOs, repository, and service.
- Cross-module imports may reference **only** public exported services via NestJS module imports. Importing another module's `*.repository`, `*.dto`, `*.controller`, or internal worker processors (`../../worker/*.processor`) is enforced as an ESLint error in `@resid/eslint-config/nest`.
- Shared primitives belong in `apps/api/src/common/` (`db/pagination.util.ts`, `orders/order-paid-webhook.util.ts`, `errors/`, `guards/`, `logger/`, `redis/`, `tenancy/`) or `packages/shared/`.

## Money & Time Invariants

1. **Money**: All database and backend amounts are non-negative integer **Rials** (`BIGINT` columns ending in `_rial`). Never use floating-point arithmetic for currency calculations.
2. **Branded `Rial` Type**: Use `type Rial`, `toRial()`, and `addRial()` from `@resid/shared` inside money-critical services and parsers (`orders`, `ingest`, `bank-parser`) so raw numbers/unvalidated arithmetic fail at compile time.
3. **Toman**: UI display-only (`rial / 10`).
4. **Timestamps**: Stored as `TIMESTAMPTZ` in UTC. Business-day reporting uses `Asia/Tehran` explicitly; Jalali conversion exists exclusively in `apps/admin/`.

## Shared Backend Conventions

- **Errors (RFC 7807)**: Throw `AppProblemException` (`apps/api/src/common/errors/problem.exception.ts`) with a code from `ERROR_CODES` (`@resid/shared`). Unhandled and NestJS `HttpException` errors are normalized globally by `ProblemDetailsFilter` as `application/problem+json` (never HTML).
- **Logging Context**: `LoggingInterceptor` initializes `AsyncLocalStorage` (`request-context.ts`) with `requestId`, `ip`, and `userAgent`. Services enrich context via `patchRequestContext({ merchantId, orderId, deviceId })` rather than manually threading IDs through every log statement.
- **Pagination & SQL Filters**: Repositories use `combineConditions`, `resolvePagination`, and `executePaginatedQuery` from `apps/api/src/common/db/pagination.util.ts`.
- **Complexity & Lint Gates**:
  - Zero ESLint disable comments allowed.
  - `@typescript-eslint/no-non-null-assertion: error`
  - `complexity <= 12`, `max-lines-per-function <= 60`, `max-depth <= 4`, `max-params <= 5`.
- **Android / Kotlin**: SMS & notifications are relayed **raw** (`SmsReceiver`, `BankNotificationListener`) — never parsed on-device. `READ_SMS` is forbidden. Release builds use `allWarningsAsErrors = true`, zero `GlobalScope`, and `HttpLoggingInterceptor.Level.NONE`.

## Verification Commands

```bash
cmd /c "pnpm --filter @resid/shared build && pnpm --filter @resid/db build"
cmd /c "pnpm lint && pnpm typecheck && pnpm test"
cmd /c "pnpm test:integration"   # requires Docker running
pwsh -File scripts/verify-all.ps1
```
