CREATE TABLE "note_members" (
	"note_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"role" text NOT NULL,
	"invited_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"revoked_at" timestamp with time zone,
	CONSTRAINT "note_members_note_id_user_id_pk" PRIMARY KEY("note_id","user_id")
);
--> statement-breakpoint
ALTER TABLE "devices" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "sync_operations" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
DROP TABLE "devices" CASCADE;--> statement-breakpoint
DROP TABLE "sync_operations" CASCADE;--> statement-breakpoint
DROP INDEX "folders_user_seq_idx";--> statement-breakpoint
DROP INDEX "notes_user_seq_idx";--> statement-breakpoint
DROP INDEX "tags_user_seq_idx";--> statement-breakpoint
ALTER TABLE "notes" ADD COLUMN "share_mode" text DEFAULT 'off' NOT NULL;--> statement-breakpoint
ALTER TABLE "notes" ADD COLUMN "share_token" text;--> statement-breakpoint
ALTER TABLE "notes" ADD COLUMN "share_password_hash" text;--> statement-breakpoint
ALTER TABLE "notes" ADD COLUMN "share_updated_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "notes" ADD COLUMN "share_expires_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "note_members" ADD CONSTRAINT "note_members_note_id_notes_id_fk" FOREIGN KEY ("note_id") REFERENCES "public"."notes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "note_members" ADD CONSTRAINT "note_members_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "note_members" ADD CONSTRAINT "note_members_invited_by_user_id_fk" FOREIGN KEY ("invited_by") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "note_members_user_idx" ON "note_members" USING btree ("user_id","note_id");--> statement-breakpoint
CREATE INDEX "notes_user_updated_idx" ON "notes" USING btree ("user_id","updated_at");--> statement-breakpoint
CREATE UNIQUE INDEX "notes_share_token_idx" ON "notes" USING btree ("share_token");--> statement-breakpoint
ALTER TABLE "folders" DROP COLUMN "version";--> statement-breakpoint
ALTER TABLE "folders" DROP COLUMN "seq";--> statement-breakpoint
ALTER TABLE "notes" DROP COLUMN "content_type";--> statement-breakpoint
ALTER TABLE "notes" DROP COLUMN "version";--> statement-breakpoint
ALTER TABLE "notes" DROP COLUMN "seq";--> statement-breakpoint
ALTER TABLE "notes" DROP COLUMN "purged_at";--> statement-breakpoint
ALTER TABLE "tags" DROP COLUMN "version";--> statement-breakpoint
ALTER TABLE "tags" DROP COLUMN "seq";--> statement-breakpoint
DROP SEQUENCE "public"."sync_seq";