ALTER TABLE "note_members" DROP CONSTRAINT "note_members_invited_by_user_id_fk";
--> statement-breakpoint
DELETE FROM "folders" WHERE "deleted_at" IS NOT NULL;--> statement-breakpoint
DELETE FROM "tags" WHERE "deleted_at" IS NOT NULL;--> statement-breakpoint
DROP INDEX "folders_user_active_name_idx";--> statement-breakpoint
DROP INDEX "folders_user_default_idx";--> statement-breakpoint
DROP INDEX "tags_user_active_name_idx";--> statement-breakpoint
CREATE UNIQUE INDEX "folders_user_active_name_idx" ON "folders" USING btree ("user_id",lower("name"));--> statement-breakpoint
CREATE UNIQUE INDEX "folders_user_default_idx" ON "folders" USING btree ("user_id") WHERE "folders"."is_default";--> statement-breakpoint
CREATE UNIQUE INDEX "tags_user_active_name_idx" ON "tags" USING btree ("user_id",lower("name"));--> statement-breakpoint
ALTER TABLE "folders" DROP COLUMN "deleted_at";--> statement-breakpoint
ALTER TABLE "folders" DROP COLUMN "created_at";--> statement-breakpoint
ALTER TABLE "folders" DROP COLUMN "updated_at";--> statement-breakpoint
ALTER TABLE "note_members" DROP COLUMN "invited_by";--> statement-breakpoint
ALTER TABLE "note_members" DROP COLUMN "updated_at";--> statement-breakpoint
ALTER TABLE "notes" DROP COLUMN "created_at";--> statement-breakpoint
ALTER TABLE "tags" DROP COLUMN "color";--> statement-breakpoint
ALTER TABLE "tags" DROP COLUMN "deleted_at";--> statement-breakpoint
ALTER TABLE "tags" DROP COLUMN "created_at";--> statement-breakpoint
ALTER TABLE "tags" DROP COLUMN "updated_at";