ALTER TABLE "cards" ADD COLUMN IF NOT EXISTS "account_number" text;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_inbound_device_sender" ON "inbound_messages" USING btree ("device_id", lower("sender"));
