CREATE TYPE "public"."translation_status" AS ENUM('ok', 'failed');--> statement-breakpoint
ALTER TYPE "public"."admin_action_type" ADD VALUE 'retranslate';--> statement-breakpoint
ALTER TYPE "public"."admin_action_type" ADD VALUE 'edit_name';--> statement-breakpoint
ALTER TYPE "public"."llm_purpose" ADD VALUE 'translate';--> statement-breakpoint
ALTER TYPE "public"."llm_purpose" ADD VALUE 'translate_check';--> statement-breakpoint
CREATE TABLE "event_translations" (
	"event_id" uuid NOT NULL,
	"lang" text NOT NULL,
	"status" "translation_status" NOT NULL,
	"headline" text,
	"neutral" text,
	"source_hash" text NOT NULL,
	"errors" text[] DEFAULT '{}' NOT NULL,
	"prompt_version" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "event_translations_event_id_lang_pk" PRIMARY KEY("event_id","lang")
);
--> statement-breakpoint
CREATE TABLE "name_translations" (
	"lang" text NOT NULL,
	"name_key" text NOT NULL,
	"name" text NOT NULL,
	"edited" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "name_translations_lang_name_key_pk" PRIMARY KEY("lang","name_key")
);
--> statement-breakpoint
CREATE TABLE "story_translations" (
	"story_id" uuid NOT NULL,
	"lang" text NOT NULL,
	"source_label" text NOT NULL,
	"label" text NOT NULL,
	CONSTRAINT "story_translations_story_id_lang_pk" PRIMARY KEY("story_id","lang")
);
--> statement-breakpoint
CREATE TABLE "summary_translations" (
	"summary_id" uuid NOT NULL,
	"lang" text NOT NULL,
	"status" "translation_status" NOT NULL,
	"summary" text,
	"errors" text[] DEFAULT '{}' NOT NULL,
	"prompt_version" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "summary_translations_summary_id_lang_pk" PRIMARY KEY("summary_id","lang")
);
--> statement-breakpoint
ALTER TABLE "event_translations" ADD CONSTRAINT "event_translations_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "story_translations" ADD CONSTRAINT "story_translations_story_id_stories_id_fk" FOREIGN KEY ("story_id") REFERENCES "public"."stories"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "summary_translations" ADD CONSTRAINT "summary_translations_summary_id_story_summaries_id_fk" FOREIGN KEY ("summary_id") REFERENCES "public"."story_summaries"("id") ON DELETE cascade ON UPDATE no action;