ALTER TYPE "public"."admin_action_type" ADD VALUE 'release_update';--> statement-breakpoint
CREATE TABLE "app_releases" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"platform" "push_platform" NOT NULL,
	"version" text NOT NULL,
	"min_version" text,
	"url" text NOT NULL,
	"notes" jsonb NOT NULL,
	"active" boolean DEFAULT false NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "app_releases_platform_unique" UNIQUE("platform")
);
