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
5. Take an advisory lock on `(merchant_id, amount)`. A second report of an already matched deposit (other source, same reference or same text, within 15 minutes) -> `ignored` / `DUPLICATE_NOTIFICATION`.
6. A personal mobile sender that is not a registered bank sender -> `unmatched` / `UNTRUSTED_SENDER`. A transaction kind without the `auto` policy -> `unmatched` / `MANUAL_REVIEW_KIND`.
7. Payment time is `min(bank_ts, received_at)`. Lock open orders with `SELECT ... FOR UPDATE` matching `(merchant_id, card_id, total_amount_rial)` reserved no later than payment time + 5m grace. Pending orders win; otherwise a cooling order paid before `expires_at` is eligible (late relay).
8. Exactly 1 match -> mark order `paid`, inbound `matched`, insert & enqueue `order.paid` webhook.
9. 0 matches -> `unmatched` with the explaining reason (`LATE_PAYMENT`, `POSSIBLE_DOUBLE_PAYMENT`, `ORDER_CANCELLED`, `ROUNDED_AMOUNT`, `NO_MATCHING_PENDING_ORDER`); >1 -> `MULTIPLE_MATCHING_ORDERS`. Both enqueue an admin notification.
