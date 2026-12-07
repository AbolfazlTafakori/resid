# Audit Module (`src/modules/audit`)

Immutable read-only audit log viewer and global `AuditService` writer invoked on every admin mutation.

## Endpoints
- `GET /v1/admin/audit` (admin JWT + RBAC `owner|admin|support`): paginated, server-filtered by `merchant_id`, `actor_user_id`, `entity`, `action`, `from`, `to`. Supports `?export=csv`.

## Contract
- Every admin mutation records `{ actorUserId, merchantId, action, entity, entityId, before, after, ip }`.
- Single-tenant and multi-tenant scoping is enforced via `TenancyService`.
