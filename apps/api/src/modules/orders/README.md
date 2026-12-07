# Orders Module (`src/modules/orders`)

Implements unique-amount payment order reservation, lookup, cancellation, and cooldown-aware expiry.

## Merchant Endpoints
- `POST /v1/orders` (`X-Api-Id` + `X-Signature` + `X-Timestamp`, optional `X-Idempotency-Key`)
- `GET /v1/orders/:id`
- `POST /v1/orders/:id/cancel`

## Admin Endpoints
- `GET /v1/admin/orders` (server-side filters including `min_amount_rial`/`max_amount_rial` + `?export=csv`)
- `GET /v1/admin/orders/:id` (detail + timeline + raw inbound message)
- `POST /v1/admin/orders/:id/cancel` (cancels pending order with audit log)
- `GET /v1/admin/orders/summary` (KPIs + 30-day revenue series + 14-day unmatched series + recent activity)

## Reserve Algorithm
- `code_max = clamp(round(base_rial * 0.02), 49, 1999)`
- Up to 5 random attempts using `ON CONFLICT (merchant_id, card_id, total_amount_rial) WHERE status IN ('pending', 'cooling') DO NOTHING`.
- Throws `AMOUNT_RANGE_EXHAUSTED` after 5 collisions or `DUPLICATE_ORDER_REF` on duplicate reference.
- `expires_at = now + 15m`, `cooldown_until = now + 45m`.
