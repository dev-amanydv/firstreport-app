ALTER TYPE "public"."admin_action_type" ADD VALUE 'ad_create';--> statement-breakpoint
ALTER TYPE "public"."admin_action_type" ADD VALUE 'ad_update';--> statement-breakpoint
ALTER TYPE "public"."admin_action_type" ADD VALUE 'ad_toggle';--> statement-breakpoint
CREATE TABLE "ad_stats" (
	"ad_id" uuid NOT NULL,
	"day" date NOT NULL,
	"views" integer DEFAULT 0 NOT NULL,
	"taps" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "ad_stats_ad_id_day_pk" PRIMARY KEY("ad_id","day")
);
--> statement-breakpoint
CREATE TABLE "ads" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"advertiser" text NOT NULL,
	"headline" text NOT NULL,
	"body" text,
	"cta_label" text NOT NULL,
	"cta_url" text NOT NULL,
	"phone" text,
	"image_url" text,
	"image_width" integer,
	"image_height" integer,
	"alt_text" text DEFAULT '' NOT NULL,
	"active" boolean DEFAULT false NOT NULL,
	"starts_at" timestamp with time zone,
	"ends_at" timestamp with time zone,
	"weight" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "ad_stats" ADD CONSTRAINT "ad_stats_ad_id_ads_id_fk" FOREIGN KEY ("ad_id") REFERENCES "public"."ads"("id") ON DELETE cascade ON UPDATE no action;