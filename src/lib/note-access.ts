import { and, eq } from "drizzle-orm";
import { noteMembers, notes } from "@/db/schema";
import { db } from "@/lib/db";
import { requireUser, unauthorized } from "@/lib/session";

export type NoteRole = "owner" | "editor" | "viewer";

export interface NoteAccess {
  note: typeof notes.$inferSelect;
  role: NoteRole;
}

/** Looks up a note together with the caller's effective role. */
export async function getNoteAccess(
  userId: string,
  noteId: string,
): Promise<NoteAccess | null> {
  const [row] = await db
    .select({
      note: notes,
      memberRole: noteMembers.role,
      memberRevokedAt: noteMembers.revokedAt,
    })
    .from(notes)
    .leftJoin(
      noteMembers,
      and(
        eq(noteMembers.noteId, notes.id),
        eq(noteMembers.userId, userId),
      ),
    )
    .where(eq(notes.id, noteId))
    .limit(1);

  if (!row) return null;
  if (row.note.userId === userId) return { note: row.note, role: "owner" };
  if (!row.memberRole || row.memberRevokedAt) return null;
  return { note: row.note, role: row.memberRole };
}

export function canReadNote(access: NoteAccess | null) {
  return Boolean(access);
}

export function canWriteNote(access: NoteAccess | null) {
  return access?.role === "owner" || access?.role === "editor";
}

export function canManageNote(access: NoteAccess | null) {
  return access?.role === "owner";
}

export function noteNotFound() {
  return Response.json({ error: "note_not_found" }, { status: 404 });
}

export function forbidden() {
  return Response.json({ error: "forbidden" }, { status: 403 });
}

type Requirement = "read" | "write" | "manage";

/**
 * Resolves the Better Auth session and the note-level permission in one step.
 * A signed-in user who is not the owner (and not a member) gets a 404 so the
 * API does not reveal whether somebody else's note id exists.
 */
export async function requireNoteAccess(
  request: Request,
  noteId: string,
  requirement: Requirement = "read",
) {
  const user = await requireUser(request);
  if (!user) return { ok: false as const, response: unauthorized() };

  const access = await getNoteAccess(user.id, noteId);
  if (!access) return { ok: false as const, response: noteNotFound() };

  const allowed =
    requirement === "read"
      ? true
      : requirement === "write"
        ? canWriteNote(access)
        : canManageNote(access);
  if (!allowed) return { ok: false as const, response: forbidden() };

  return { ok: true as const, user, ...access };
}
