# Bank Patterns Module (`src/modules/bank-patterns`)

Server-side Iranian bank SMS & notification regex parser with versioning, live testing, sender mapping, and hot reload.

## Endpoints
- `GET /v1/admin/bank-patterns` (supports `?export=csv`)
- `POST /v1/admin/bank-patterns`
- `PATCH /v1/admin/bank-patterns/:id` (increments `version` and hot-reloads)
- `DELETE /v1/admin/bank-patterns/:id`
- `POST /v1/admin/bank-patterns/test` — live regex + Persian digit normalization tester
- `POST /v1/admin/bank-patterns/reload` — manual cache reload
- `GET / POST / DELETE /v1/admin/bank-senders`
