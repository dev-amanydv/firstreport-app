ALTER TABLE "events" ADD COLUMN "places" text[] DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "local_only" boolean DEFAULT false NOT NULL;