CREATE TABLE IF NOT EXISTS "telegram_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"token" text NOT NULL,
	"payment_link_id" uuid NOT NULL,
	"merchant_id" uuid NOT NULL,
	"chat_id" bigint,
	"message_id" integer,
	"status" text DEFAULT 'new' NOT NULL,
	"opened_at" timestamp with time zone,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "telegram_sessions" ADD CONSTRAINT "telegram_sessions_payment_link_id_payment_links_id_fk" FOREIGN KEY ("payment_link_id") REFERENCES "public"."payment_links"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "telegram_sessions" ADD CONSTRAINT "telegram_sessions_merchant_id_merchants_id_fk" FOREIGN KEY ("merchant_id") REFERENCES "public"."merchants"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uniq_telegram_sessions_token" ON "telegram_sessions" USING btree ("token");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_telegram_sessions_link" ON "telegram_sessions" USING btree ("payment_link_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_telegram_sessions_chat" ON "telegram_sessions" USING btree ("chat_id");
