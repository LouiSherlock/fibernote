CREATE TABLE "folders" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"name" text NOT NULL,
	"is_default" boolean DEFAULT false NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"seq" bigint DEFAULT nextval('sync_seq') NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "notes" ADD COLUMN "folder_id" uuid;--> statement-breakpoint
ALTER TABLE "notes" ADD COLUMN "purged_at" timestamp with time zone;--> statement-breakpoint
INSERT INTO "folders" ("id", "user_id", "name", "is_default", "version", "seq", "created_at", "updated_at")
SELECT gen_random_uuid(), "id", '默认空间', true, 1, nextval('sync_seq'), now(), now()
FROM "user";--> statement-breakpoint
UPDATE "notes" AS note
SET "folder_id" = folder."id"
FROM "folders" AS folder
WHERE folder."user_id" = note."user_id" AND folder."is_default";--> statement-breakpoint
ALTER TABLE "notes" ALTER COLUMN "folder_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "folders" ADD CONSTRAINT "folders_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "folders_user_seq_idx" ON "folders" USING btree ("user_id","seq");--> statement-breakpoint
CREATE UNIQUE INDEX "folders_user_active_name_idx" ON "folders" USING btree ("user_id",lower("name")) WHERE "folders"."deleted_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "folders_user_default_idx" ON "folders" USING btree ("user_id") WHERE "folders"."is_default" and "folders"."deleted_at" is null;--> statement-breakpoint
ALTER TABLE "notes" ADD CONSTRAINT "notes_folder_id_folders_id_fk" FOREIGN KEY ("folder_id") REFERENCES "public"."folders"("id") ON DELETE cascade ON UPDATE no action;