import { sql, type SQL } from "drizzle-orm";
import { notes } from "@/db/schema";

export interface TrashNoteRow {
  id: string;
  title: string;
  folderId: string;
  tagIds: string[];
}

export interface TrashNoteRestoreUpdate {
  id: string;
  folderId: string;
  tagIds: string[];
}

export function buildTrashNoteRestoreUpdates(
  rows: TrashNoteRow[],
  activeFolderIds: Set<string>,
  activeTagIds: Set<string>,
  defaultFolderId: string,
): TrashNoteRestoreUpdate[] {
  return rows.map((row) => ({
    id: row.id,
    folderId: activeFolderIds.has(row.folderId)
      ? row.folderId
      : defaultFolderId,
    tagIds: [...new Set(row.tagIds)].filter((id) => activeTagIds.has(id)),
  }));
}

export function buildTagIdRemovalExpression(tagId: string): SQL<string[]> {
  return sql<string[]>`COALESCE(
    (
      SELECT jsonb_agg(tag_entry.tag_id ORDER BY tag_entry.ordinal)
      FROM jsonb_array_elements_text(${notes.tagIds})
        WITH ORDINALITY AS tag_entry(tag_id, ordinal)
      WHERE tag_entry.tag_id <> ${tagId}
    ),
    '[]'::jsonb
  )`;
}

export function buildDeleteTagNotesStatement(
  userId: string,
  tagId: string,
): SQL {
  return sql`UPDATE ${notes}
    SET tag_ids = ${buildTagIdRemovalExpression(tagId)}
    WHERE user_id = ${userId}
      AND tag_ids @> ${JSON.stringify([tagId])}::jsonb`;
}

export function buildRestoreTrashStatement(
  userId: string,
  updates: TrashNoteRestoreUpdate[],
  updatedAt: Date,
): SQL {
  const rows = updates.map((update) => ({
    id: update.id,
    folder_id: update.folderId,
    tag_ids: update.tagIds,
  }));

  return sql`UPDATE ${notes} AS note
    SET folder_id = restored.folder_id,
        tag_ids = restored.tag_ids,
        deleted_at = NULL,
        updated_at = ${updatedAt}
    FROM jsonb_to_recordset(${JSON.stringify(rows)}::jsonb)
      AS restored(id uuid, folder_id uuid, tag_ids jsonb)
    WHERE note.id = restored.id
      AND note.user_id = ${userId}
      AND note.deleted_at IS NOT NULL`;
}
