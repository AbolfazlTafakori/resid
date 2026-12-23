CREATE TABLE "card_shares" (
	"card_id" uuid NOT NULL REFERENCES "cards"("id") ON DELETE cascade,
	"merchant_id" uuid NOT NULL REFERENCES "merchants"("id") ON DELETE cascade,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "card_shares_card_id_merchant_id_pk" PRIMARY KEY("card_id","merchant_id")
);
--> statement-breakpoint
CREATE INDEX "idx_card_shares_merchant" ON "card_shares" USING btree ("merchant_id");--> statement-breakpoint
CREATE TABLE "report_viewers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"merchant_id" uuid NOT NULL REFERENCES "merchants"("id") ON DELETE cascade,
	"label" text NOT NULL,
	"code_hash" text,
	"code_expires_at" timestamp with time zone,
	"token_hash" text,
	"last_seen_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	"created_by" uuid REFERENCES "users"("id") ON DELETE set null,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "report_viewers_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE INDEX "idx_report_viewers_merchant" ON "report_viewers" USING btree ("merchant_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uniq_report_viewer_code" ON "report_viewers" USING btree ("code_hash");--> statement-breakpoint
CREATE UNIQUE INDEX "uniq_open_card_amount" ON "orders" USING btree ("card_id","total_amount_rial") WHERE "orders"."status" IN ('pending', 'cooling');--> statement-breakpoint
CREATE INDEX "idx_orders_card_amount" ON "orders" USING btree ("card_id","total_amount_rial");--> statement-breakpoint
CREATE INDEX "idx_orders_merchant_paid" ON "orders" USING btree ("merchant_id","paid_at");--> statement-breakpoint
DROP INDEX "uniq_open_amount";--> statement-breakpoint
DROP INDEX "idx_orders_pending";
