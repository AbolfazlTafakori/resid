# Cards Module (`src/modules/cards`)

Manages bank cards and SHEBA numbers scoped per merchant (`merchant_id`), with soft-delete support.

## Endpoints
- `GET /v1/admin/merchants/:merchantId/cards` (supports `?export=csv`)
- `POST /v1/admin/merchants/:merchantId/cards`
- `PATCH /v1/admin/merchants/:merchantId/cards/:id`
- `DELETE /v1/admin/merchants/:merchantId/cards/:id`
