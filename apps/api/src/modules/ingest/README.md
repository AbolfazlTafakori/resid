# Ingest Module (`src/modules/ingest`)

Receives raw bank SMS/notifications from paired Android devices, deduplicates, parses server-side via `bank-patterns`, matches against pending orders inside a `SELECT ... FOR UPDATE` transaction, and enqueues webhooks or admin alerts.

## Endpoints
- `POST /v1/ingest` (Device HMAC) -> `{ accepted, dedupe, match, inbound_id, match_status, order_id }`
- `GET /v1/admin/inbound` (Admin JWT, CSV export supported)

## Match Algorithm
1. Validate device HMAC + nonce + active device/merchant.
2. Compute `dedupe_hash = sha256(device_uuid|sender|bank_ts|body)`; idempotent 200 on duplicate.
3. Insert `inbound_messages` (`match_status='new'`).
4. Parse with active `bank_patterns`; mark `invalid` on parse failure.
5. Lock pending orders with `SELECT ... FOR UPDATE` matching `(merchant_id, card_id, total_amount_rial, status='pending')` and `bank_ts BETWEEN reserved_at - 5m AND now()`.
6. Exactly 1 match -> mark order `paid`, inbound `matched`, insert & enqueue `order.paid` webhook.
7. 0 or >1 matches -> mark `unmatched` and enqueue admin notification.
