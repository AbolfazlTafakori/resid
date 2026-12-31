-- The source and destination on an issued quote are immutable. Slot records
-- the position at issue time, not an index into the merchant's current wallet list.
ALTER TABLE crypto_deposits
  DROP CONSTRAINT crypto_deposits_wallet_slot_check,
  DROP CONSTRAINT crypto_deposits_check2,
  ADD CONSTRAINT crypto_deposits_wallet_slot_positive CHECK (wallet_slot > 0);
