CREATE TABLE crypto_sources (
 merchant_id uuid PRIMARY KEY REFERENCES merchants(id) ON DELETE CASCADE,
 allowed jsonb NOT NULL,
 updated_by uuid NOT NULL REFERENCES users(id),
 updated_at timestamptz NOT NULL DEFAULT now()
);
