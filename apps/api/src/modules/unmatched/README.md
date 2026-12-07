# Unmatched Module (`src/modules/unmatched`)

Operator resolution queue for inbound bank messages that had zero matches, multiple matches, or parse failures.

## Endpoints
- `GET /v1/admin/unmatched` (supports `?export=csv`, returns matching pending `candidate_orders` per item)
- `POST /v1/admin/unmatched/:id/confirm` (`{ order_id }` — transactional `SELECT ... FOR UPDATE`, marks order `paid`, enqueues `order.paid` webhook, writes audit log)
- `POST /v1/admin/unmatched/:id/ignore` (optional `{ reason }` — marks inbound `ignored`, writes audit log)
