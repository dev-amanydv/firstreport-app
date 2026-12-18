CREATE TABLE "tts_calls" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid,
	"provider" text NOT NULL,
	"voice" text NOT NULL,
	"chars" integer NOT NULL,
	"cost_usd" numeric(12, 6) DEFAULT 0 NOT NULL,
	"latency_ms" integer NOT NULL,
	"ok" boolean NOT NULL,
	"error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "audio_url" text;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "audio_text_hash" text;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "audio_generated_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "tts_calls" ADD CONSTRAINT "tts_calls_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "tts_calls_created_idx" ON "tts_calls" USING btree ("created_at");