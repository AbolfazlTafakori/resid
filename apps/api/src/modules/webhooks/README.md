# Webhooks Module (`src/modules/webhooks`)

Monitors outbound webhook deliveries and provides manual replay via BullMQ. Outbound payloads are signed with `HMAC-SHA256(body + timestamp, webhook_secret)` in `X-Resid-Signature`.

## Endpoints
- `GET /v1/admin/webhooks` (supports `?export=csv`)
- `GET /v1/admin/merchants/:merchantId/webhooks` (supports `?export=csv`)
- `POST /v1/admin/webhooks/:id/replay`
