UPDATE "folders" AS conflicting
SET "name" = '默认笔记（' || left(conflicting."id"::text, 8) || '）'
WHERE conflicting."is_default" = false
	AND lower(conflicting."name") = lower('默认笔记')
	AND EXISTS (
		SELECT 1
		FROM "folders" AS def
		WHERE def."user_id" = conflicting."user_id"
			AND def."is_default" = true
			AND def."name" <> '默认笔记'
	);
--> statement-breakpoint
UPDATE "folders"
SET "name" = '默认笔记'
WHERE "is_default" = true AND "name" <> '默认笔记';
