CREATE TABLE crypto_deposits (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 page_id uuid NOT NULL REFERENCES payment_pages(id),
 merchant_id uuid NOT NULL REFERENCES merchants(id),
 source text NOT NULL CHECK (source IN ('iran','international')),
 wallet_slot smallint NOT NULL CHECK (wallet_slot BETWEEN 1 AND 4),
 asset text NOT NULL,
 network text NOT NULL,
 token_master text,
 address text NOT NULL,
 amount_atomic numeric(78,0) NOT NULL CHECK(amount_atomic > 0),
 decimals smallint NOT NULL CHECK(decimals BETWEEN 0 AND 18),
 net_rial bigint NOT NULL CHECK(net_rial > 0),
 gross_rial bigint NOT NULL CHECK(gross_rial >= net_rial),
 rate_rial bigint NOT NULL CHECK(rate_rial > 0),
 created_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL,
 txid text,
 status text NOT NULL DEFAULT 'waiting' CHECK(status IN ('waiting','review','approved','held')),
 reviewed_by uuid REFERENCES users(id),
 review_note text,
 reviewed_at timestamptz,
 CHECK ((status = 'waiting') = (txid IS NULL)),
 CHECK ((source='iran' AND wallet_slot IN (1,2)) OR (source='international' AND wallet_slot IN (3,4))),
 reserved boolean NOT NULL DEFAULT true,
 UNIQUE(txid)
);
--> statement-breakpoint
CREATE UNIQUE INDEX crypto_active_amount ON crypto_deposits(network,asset,address,amount_atomic) WHERE reserved;
--> statement-breakpoint
CREATE INDEX crypto_deposits_shop ON crypto_deposits(merchant_id,created_at DESC);
