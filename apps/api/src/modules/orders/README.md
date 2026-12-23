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
- `code_max` = 9,990 Rial (999 Toman) below 10,000,000 Rial, 99,990 Rial (9,999 Toman) from there up; near the 150,000,000 Rial card-to-card cap it shrinks so the total still fits
- Up to 10 random attempts, then the codes still free, using `ON CONFLICT (merchant_id, card_id, total_amount_rial) WHERE status IN ('pending', 'cooling') DO NOTHING`.
- Without a `card_id`, the merchant's active cards take turns, one order each. A full card is skipped for the next one.
- An amount stays taken for the cooldown (45m) after its order was paid or cancelled. Only when every card is full can it be reused after 15m.
- Throws `AMOUNT_RANGE_EXHAUSTED` when no code is free on any card or `DUPLICATE_ORDER_REF` on duplicate reference.
- `expires_at = now + 15m`, `cooldown_until = now + 45m`.
