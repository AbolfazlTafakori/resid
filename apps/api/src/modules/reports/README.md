# Reports Module (`src/modules/reports`)

Sales of each shop, kept apart even when shops share cards. Only `paid` orders count as sales; `reversed`
orders are listed separately. Days are Tehran days.

## Endpoints
- `GET /v1/admin/sales` compares every shop the admin may see (`days` or `from`/`to`, `merchant_id`, `?export=csv`)
- `GET /v1/merchant/sales` returns the signed-in shop only
- `GET|POST /v1/admin/merchants/:merchantId/report-viewers`, `DELETE …/:id`, and the same under
  `/v1/merchant/report-viewers`
- `POST /v1/app/reports/connect` (`{ "code": "12345678" }`) exchanges a code for a token
- `GET /v1/app/reports/sales?days=30` (`Authorization: Bearer rrv_…`) returns the token's own shop

## Read-only phones
An operator creates an 8-digit code for one shop. It works once, for 10 minutes, with the same rate limit and
lockout as device pairing. The phone gets a token that reads that shop's sales and opens nothing else. Only
hashes of the code and token are stored, and access can be removed at any time. A phone that watches several
shops holds one token for each.
