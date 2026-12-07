CREATE TYPE "public"."brand_logo_position" AS ENUM('top', 'center', 'inline');--> statement-breakpoint
CREATE TYPE "public"."brand_radius" AS ENUM('sm', 'md', 'lg', 'full');--> statement-breakpoint
CREATE TYPE "public"."sender_proposal_status" AS ENUM('pending', 'approved', 'rejected');--> statement-breakpoint
CREATE TYPE "public"."user_role" AS ENUM('owner', 'merchant');--> statement-breakpoint
ALTER TYPE "public"."order_status" ADD VALUE 'paid_review' BEFORE 'expired';--> statement-breakpoint
ALTER TYPE "public"."payment_link_status" ADD VALUE 'paid_review' BEFORE 'expired';--> statement-breakpoint
CREATE TABLE "merchant_brands" (
	"merchant_id" uuid PRIMARY KEY NOT NULL,
	"logo_url" text,
	"accent_color" text DEFAULT '#047857' NOT NULL,
	"bg_color" text,
	"radius" "brand_radius" DEFAULT 'lg' NOT NULL,
	"font_scale" numeric(3, 2) DEFAULT '1.00' NOT NULL,
	"logo_position" "brand_logo_position" DEFAULT 'top' NOT NULL,
	"instructions_text" text,
	"success_text" text,
	"show_powered_by" boolean DEFAULT true NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "plans" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"display_name_fa" text NOT NULL,
	"fee_percent" numeric(5, 2) DEFAULT '2.00' NOT NULL,
	"min_amount_rial" bigint DEFAULT 10000 NOT NULL,
	"max_amount_rial" bigint DEFAULT 2000000000 NOT NULL,
	"auto_confirm_limit_rial" bigint,
	"features" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "plans_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "sender_whitelist_proposals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"merchant_id" uuid NOT NULL,
	"inbound_id" uuid,
	"bank_code" text NOT NULL,
	"sender" text NOT NULL,
	"note" text,
	"status" "sender_proposal_status" DEFAULT 'pending' NOT NULL,
	"proposed_by_user_id" uuid,
	"reviewed_by_user_id" uuid,
	"reviewed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "merchants" ADD COLUMN "plan_id" uuid;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "fee_rial" bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "net_rial" bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "escalated_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "role" "user_role" DEFAULT 'owner' NOT NULL;--> statement-breakpoint
ALTER TABLE "merchant_brands" ADD CONSTRAINT "merchant_brands_merchant_id_merchants_id_fk" FOREIGN KEY ("merchant_id") REFERENCES "public"."merchants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sender_whitelist_proposals" ADD CONSTRAINT "sender_whitelist_proposals_merchant_id_merchants_id_fk" FOREIGN KEY ("merchant_id") REFERENCES "public"."merchants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sender_whitelist_proposals" ADD CONSTRAINT "sender_whitelist_proposals_inbound_id_inbound_messages_id_fk" FOREIGN KEY ("inbound_id") REFERENCES "public"."inbound_messages"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sender_whitelist_proposals" ADD CONSTRAINT "sender_whitelist_proposals_proposed_by_user_id_users_id_fk" FOREIGN KEY ("proposed_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sender_whitelist_proposals" ADD CONSTRAINT "sender_whitelist_proposals_reviewed_by_user_id_users_id_fk" FOREIGN KEY ("reviewed_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_sender_proposals_status_created" ON "sender_whitelist_proposals" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "idx_sender_proposals_merchant_created" ON "sender_whitelist_proposals" USING btree ("merchant_id","created_at");--> statement-breakpoint
ALTER TABLE "merchants" ADD CONSTRAINT "merchants_plan_id_plans_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."plans"("id") ON DELETE set null ON UPDATE no action;