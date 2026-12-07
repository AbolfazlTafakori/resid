# API Keys Module (`src/modules/api-keys`)

Issues, rotates, and revokes merchant HMAC API keys. Secrets are sealed with AES-256-GCM at rest in `key_secret_hash` and only displayed once on creation/rotation.

## Endpoints
- `GET /v1/admin/merchants/:merchantId/api-keys`
- `POST /v1/admin/merchants/:merchantId/api-keys`
- `POST /v1/admin/merchants/:merchantId/api-keys/:id/rotate`
- `POST /v1/admin/merchants/:merchantId/api-keys/:id/revoke`
