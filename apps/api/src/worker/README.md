# BullMQ Workers (`src/worker`)

Background job queues and processors built exclusively on BullMQ + Redis.

## Queues & Processors
- `webhook-delivery` (`WebhookDeliveryProcessor`): Signs outbound webhook payloads with `HMAC-SHA256(timestamp + "." + body, webhook_secret)` and delivers HTTP POST with exponential backoff (5 attempts).
- `order-expiry` (`OrderExpiryProcessor`): Transitions expired `pending` orders to `cooling` while `cooldown_until > now()`, then to `expired` once `cooldown_until <= now()` so the partial unique index `uniq_open_card_amount` protects the amount through cooldown.
- `device-timeout` (`DeviceTimeoutProcessor`): Scans active devices with missing/stale heartbeats (> 180s) and emits Prometheus gauges + admin alerts.
