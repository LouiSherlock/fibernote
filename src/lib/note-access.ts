import { and, eq, inArray } from "drizzle-orm";
import { notes } from "@/db/schema";
import { db } from "@/lib/db";
import { requireUser, unauthorized } from "@/lib/session";

export interface NoteAccess {
  note: typeof notes.$inferSelect;
}

/** Looks up a note owned by the specified user. */
export async function getOwnedNote(userId: string, noteId: string) {
  const [note] = await db
    .select()
    .from(notes)
    .where(and(eq(notes.id, noteId), eq(notes.userId, userId)))
    .limit(1);

  return note ?? null;
}

/** Batch variant that avoids one session and one query per note id. */
export async function getOwnedNotesByIds(userId: string, noteIds: string[]) {
  if (noteIds.length === 0) return [];
  return db
    .select()
    .from(notes)
    .where(and(eq(notes.userId, userId), inArray(notes.id, noteIds)));
}

export function noteNotFound() {
  return Response.json({ error: "note_not_found" }, { status: 404 });
}

/**
 * Resolves the session and note ownership together. Non-owned notes return 404
 * so the API does not reveal whether another user's note id exists.
 */
export async function requireOwnedNote(request: Request, noteId: string) {
  const user = await requireUser(request);
  if (!user) return { ok: false as const, response: unauthorized() };

  const note = await getOwnedNote(user.id, noteId);
  if (!note) return { ok: false as const, response: noteNotFound() };

  return { ok: true as const, user, note };
}
