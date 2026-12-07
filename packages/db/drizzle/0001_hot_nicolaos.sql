CREATE TABLE "alerts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"merchant_id" uuid,
	"rule" text NOT NULL,
	"severity" text DEFAULT 'warning' NOT NULL,
	"entity_id" text,
	"dedupe_key" text NOT NULL,
	"title" text NOT NULL,
	"message" text NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"read_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app_releases" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"version_code" integer NOT NULL,
	"version_name" text NOT NULL,
	"min_supported_version_code" integer DEFAULT 1 NOT NULL,
	"force" boolean DEFAULT false NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"sha256" text NOT NULL,
	"file_size_bytes" bigint NOT NULL,
	"storage_filename" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"published_by" uuid,
	"published_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "app_releases_version_code_unique" UNIQUE("version_code")
);
--> statement-breakpoint
CREATE TABLE "bank_packages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"bank_code" text NOT NULL,
	"package_name" text NOT NULL,
	"app_name_fa" text NOT NULL,
	"verified" boolean DEFAULT false NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "bank_packages_package_name_unique" UNIQUE("package_name")
);
--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN "pairing_code_hash" text;--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN "version_code" integer;--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN "device_model" text;--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN "android_version" text;--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN "manufacturer" text;--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN "battery_optimized" boolean;--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN "exact_alarm" boolean;--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN "sim_count" integer;--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN "last_sms_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "must_change_password" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "totp_required" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "alerts" ADD CONSTRAINT "alerts_merchant_id_merchants_id_fk" FOREIGN KEY ("merchant_id") REFERENCES "public"."merchants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app_releases" ADD CONSTRAINT "app_releases_published_by_users_id_fk" FOREIGN KEY ("published_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_alerts_dedupe_created" ON "alerts" USING btree ("dedupe_key","created_at");--> statement-breakpoint
CREATE INDEX "idx_alerts_unread_created" ON "alerts" USING btree ("read_at","created_at");