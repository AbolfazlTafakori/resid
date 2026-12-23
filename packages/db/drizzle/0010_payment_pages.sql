CREATE TABLE "payment_pages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"public_id" text NOT NULL,
	"merchant_id" uuid NOT NULL REFERENCES "merchants"("id") ON DELETE cascade,
	"title" text NOT NULL,
	"note" text,
	"min_amount_rial" bigint DEFAULT 10000 NOT NULL,
	"max_amount_rial" bigint,
	"card_id" uuid REFERENCES "cards"("id") ON DELETE set null,
	"ttl_seconds" integer DEFAULT 900 NOT NULL,
	"callback_url" text,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "uniq_payment_pages_public_id" ON "payment_pages" USING btree ("public_id");
--> statement-breakpoint
CREATE INDEX "idx_payment_pages_merchant" ON "payment_pages" USING btree ("merchant_id");
--> statement-breakpoint
ALTER TABLE "payment_links" ADD COLUMN "page_id" uuid REFERENCES "payment_pages"("id") ON DELETE set null;
--> statement-breakpoint
CREATE INDEX "idx_payment_links_page_created" ON "payment_links" USING btree ("page_id","created_at");
