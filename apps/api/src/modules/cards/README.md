# Cards Module (`src/modules/cards`)

Manages bank cards and SHEBA numbers scoped per merchant (`merchant_id`), with soft-delete support.

## Endpoints
- `GET /v1/admin/merchants/:merchantId/cards` (supports `?export=csv`)
- `POST /v1/admin/merchants/:merchantId/cards`
- `PATCH /v1/admin/merchants/:merchantId/cards/:id`
- `DELETE /v1/admin/merchants/:merchantId/cards/:id`
- `PUT /v1/admin/merchants/:merchantId/cards/:id/shares` (`{ "merchant_ids": [...] }`)

## Shared cards
A card belongs to one shop, and that shop's phone relays its messages. `card_shares` lets other shops
of the same owner take payments on it.
- The unique amount is locked per card (`uniq_open_card_amount`), so two shops never wait for the same
  amount on one account. All shops on a card share its free codes.
- A deposit is matched by card and exact total over every shop, then credited to the order's own shop.
  Only that shop's webhook fires, and the inbound message moves to it.
- Only the owning shop can change, delete or pair the card. Ending a share stops new orders; orders that
  are already open are still confirmed.
- One bank account cannot be registered as a separate card in a second shop (`ACCOUNT_IN_OTHER_SHOP`).
