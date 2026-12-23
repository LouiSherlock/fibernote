CREATE INDEX "notes_folder_id_idx" ON "notes" USING btree ("folder_id");--> statement-breakpoint
CREATE INDEX "notes_active_user_folder_updated_idx" ON "notes" USING btree ("user_id","folder_id","updated_at") WHERE "notes"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "notes_tag_ids_gin_idx" ON "notes" USING gin ("tag_ids" jsonb_path_ops);