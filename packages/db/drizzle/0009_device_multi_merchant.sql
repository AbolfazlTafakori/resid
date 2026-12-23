CREATE TABLE "device_merchants" (
	"device_id" uuid NOT NULL REFERENCES "devices"("id") ON DELETE cascade,
	"merchant_id" uuid NOT NULL REFERENCES "merchants"("id") ON DELETE cascade,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "device_merchants_device_id_merchant_id_pk" PRIMARY KEY("device_id","merchant_id")
);
--> statement-breakpoint
CREATE INDEX "idx_device_merchants_merchant" ON "device_merchants" USING btree ("merchant_id");
