-- 0004_add_projects.sql and 0005_add_password_reset_table.sql were applied by
-- hand in production but never entered drizzle's journal, so a fresh database
-- never got Project, PasswordReset or Chat.projectId. Their statements are
-- idempotent and repeated here: they create what is missing on a fresh
-- install and change nothing where the tables already exist.
-- Create Project table
CREATE TABLE IF NOT EXISTS "Project" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "name" VARCHAR(100) NOT NULL,
  "description" TEXT,
  "emoji" VARCHAR(10) DEFAULT '📁',
  "userId" UUID NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  "createdAt" TIMESTAMP NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMP NOT NULL DEFAULT NOW()
);
--> statement-breakpoint

-- Add projectId column to Chat table
ALTER TABLE "Chat" ADD COLUMN IF NOT EXISTS "projectId" UUID REFERENCES "Project"("id") ON DELETE SET NULL;
--> statement-breakpoint

-- Create index for faster project lookups by user
CREATE INDEX IF NOT EXISTS "Project_userId_idx" ON "Project"("userId");
--> statement-breakpoint

-- Create index for faster chat lookups by project
CREATE INDEX IF NOT EXISTS "Chat_projectId_idx" ON "Chat"("projectId");
--> statement-breakpoint
-- Create password reset table
CREATE TABLE IF NOT EXISTS "PasswordReset" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "userId" UUID NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  "token" VARCHAR(255) NOT NULL,
  "expiresAt" TIMESTAMP NOT NULL,
  "createdAt" TIMESTAMP NOT NULL DEFAULT NOW()
);
--> statement-breakpoint

-- Create an index on token for faster lookups
CREATE INDEX IF NOT EXISTS "password_reset_token_idx" ON "PasswordReset" ("token");
--> statement-breakpoint

-- Create an index on userId for faster lookups and to enforce uniqueness
CREATE UNIQUE INDEX IF NOT EXISTS "password_reset_user_idx" ON "PasswordReset" ("userId");
--> statement-breakpoint
-- New: tool lessons (lib/analysis/lessons.ts).
CREATE TABLE IF NOT EXISTS "ToolLesson" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"userId" uuid NOT NULL,
	"toolName" varchar(64) NOT NULL,
	"signature" varchar(32) NOT NULL,
	"error" text NOT NULL,
	"failedInput" text,
	"fixedInput" text,
	"hits" integer DEFAULT 1 NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "ToolLesson" ADD CONSTRAINT "ToolLesson_userId_User_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "ToolLesson_user_signature" ON "ToolLesson" USING btree ("userId","signature");
