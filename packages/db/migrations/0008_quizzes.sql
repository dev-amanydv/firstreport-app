ALTER TYPE "public"."llm_purpose" ADD VALUE 'quiz';--> statement-breakpoint
CREATE TABLE "quizzes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"quiz_date" date NOT NULL,
	"questions" jsonb NOT NULL,
	"gen_version" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "quizzes_quiz_date_unique" UNIQUE("quiz_date")
);
