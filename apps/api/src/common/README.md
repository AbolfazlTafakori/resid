# Common Infrastructure (`src/common`)

Cross-cutting global NestJS providers, security guards, RFC 7807 error formatting, Zod validation, structured Pino logging, Redis rate limiting, and tenancy resolution.

## Components
- `config/`: Zod-validated runtime configuration (`TENANCY_MODE=multi|single`, secrets, DB/Redis URLs).
- `db/`: `DrizzleService` managing `pg.Pool` and Drizzle PostgreSQL schema bindings.
- `redis/`: `RedisService` providing atomic nonce anti-replay (`SET NX EX`), idempotency storage, Lua token-bucket rate limiting, and BullMQ connections.
- `hmac/`: Timestamp skew verification (`<= 300s`), merchant HMAC (`body + timestamp`), and device HMAC (`timestamp + nonce + body`).
- `guards/`:
  - `MerchantHmacGuard`: authenticates `X-Api-Id`, `X-Timestamp`, `X-Signature`, checks scopes and Redis token-bucket limits.
  - `DeviceHmacGuard`: authenticates `X-Device-Id`, `X-Timestamp`, `X-Nonce`, `X-Signature`, verifies active device & replay nonce.
  - `AdminJwtGuard` & `RolesGuard`: validates `httpOnly` cookie / Bearer JWT and merchant RBAC (`owner | admin | support`).
  - `MetricsTokenGuard`: protects `/metrics` with `METRICS_TOKEN`.
- `filters/`: `ProblemDetailsFilter` formatting all errors as RFC 7807 `application/problem+json`.
- `pipes/`: `ZodValidationPipe` enforcing strict Zod input validation (`class-validator` is never used).
- `logger/`: `PinoLoggerService` + `AsyncLocalStorage` correlation ID (`requestId`, `merchantId`, `orderId`, `deviceId`).
- `tenancy/`: `TenancyService` supporting multi-tenant isolation and single-tenant env mode (`TENANCY_MODE=single`).
