# Merchants Module (`src/modules/merchants`)

Multi-tenant merchant CRUD, webhook configuration, suspension/activation, and tenant settings.

## Endpoints
- `GET /v1/admin/merchants` (CSV export supported)
- `POST /v1/admin/merchants`
- `GET /v1/admin/merchants/:merchantId`
- `PATCH /v1/admin/merchants/:merchantId`
- `POST /v1/admin/merchants/:merchantId/suspend`
- `POST /v1/admin/merchants/:merchantId/activate`
- `GET /v1/admin/merchants/:merchantId/settings`
- `PATCH /v1/admin/merchants/:merchantId/settings`
