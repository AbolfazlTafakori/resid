ALTER TABLE payment_pages
  ADD COLUMN crypto_approved_by uuid REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN crypto_approved_at timestamptz;
--> statement-breakpoint
ALTER TABLE crypto_sources
  ADD COLUMN wallets jsonb NOT NULL DEFAULT '[]',
  ADD COLUMN revision uuid NOT NULL DEFAULT gen_random_uuid();
--> statement-breakpoint
-- Existing permissions predate owner approval. Require explicit selection again.
UPDATE crypto_sources SET allowed='{"iran":[],"international":[]}';
--> statement-breakpoint
ALTER TABLE crypto_deposits
  ADD COLUMN authorized_by uuid REFERENCES users(id),
  ADD CONSTRAINT crypto_canonical_txid CHECK (txid IS NULL OR txid ~ '^[0-9a-f]{64}$');
--> statement-breakpoint
ALTER TABLE orders ALTER COLUMN card_id DROP NOT NULL,
  ADD COLUMN crypto_deposit_id uuid UNIQUE REFERENCES crypto_deposits(id),
  ADD CONSTRAINT orders_payment_origin CHECK (
    (card_id IS NOT NULL AND crypto_deposit_id IS NULL) OR
    (card_id IS NULL AND crypto_deposit_id IS NOT NULL AND status = 'paid'
      AND matched_inbound_id IS NULL AND paid_at IS NOT NULL AND code = 0)
  );
--> statement-breakpoint
CREATE UNIQUE INDEX uniq_crypto_paid_event ON events(order_id) WHERE event='order.paid' AND payload->'data'->>'inbound_source'='crypto';
