ALTER TYPE "public"."order_status" ADD VALUE IF NOT EXISTS 'reversed';--> statement-breakpoint
ALTER TYPE "public"."payment_link_status" ADD VALUE IF NOT EXISTS 'reversed';--> statement-breakpoint
ALTER TYPE "public"."inbound_match_status" ADD VALUE IF NOT EXISTS 'reversed';
