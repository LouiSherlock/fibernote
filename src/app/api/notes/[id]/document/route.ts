import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { noteMembers, notes } from "@/db/schema";
import { db } from "@/lib/db";
import { requireNoteAccess } from "@/lib/note-access";
import { nextSyncSeq } from "@/lib/sync-seq";
import {
  applyDocumentUpdate,
  decodeDocumentState,
  encodeDocumentState,
} from "@/lib/yjs-document";

const noteIdSchema = z.string().uuid();

const updateSchema = z.object({
  update: z.string().min(1).max(12_000_000),
  baseVersion: z.number().int().min(0),
});

const MAX_DOCUMENT_BYTES = 8 * 1024 * 1024;

type RouteParams = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: RouteParams) {
  const { id } = await params;
  if (!noteIdSchema.safeParse(id).success) {
    return Response.json({ error: "invalid_note_id" }, { status: 400 });
  }

  const access = await requireNoteAccess(request, id, "read");
  if (!access.ok) return access.response;

  const note = access.note;
  if (note.deletedAt || note.purgedAt) {
    return Response.json({ error: "note_not_found" }, { status: 404 });
  }

  return Response.json({
    noteId: note.id,
    state: note.yjsState ? encodeDocumentState(note.yjsState) : null,
    version: note.documentVersion,
    content: note.content,
    title: note.title,
    role: access.role,
  });
}

export async function PUT(request: Request, { params }: RouteParams) {
  const { id } = await params;
  if (!noteIdSchema.safeParse(id).success) {
    return Response.json({ error: "invalid_note_id" }, { status: 400 });
  }

  const access = await requireNoteAccess(request, id, "write");
  if (!access.ok) return access.response;

  const body: unknown = await request.json().catch(() => null);
  const parsed = updateSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "invalid_document_update" }, { status: 400 });
  }

  let update: Uint8Array;
  try {
    update = decodeDocumentState(parsed.data.update);
  } catch {
    return Response.json({ error: "invalid_document_update" }, { status: 400 });
  }

  try {
    const result = await db.transaction(async (tx) => {
      // Take the cursor lock before the row lock so document writes and
      // metadata pushes acquire locks in the same order.
      const seq = await nextSyncSeq(tx);
      const [note] = await tx
        .select()
        .from(notes)
        .where(eq(notes.id, id))
        .for("update")
        .limit(1);
      if (!note) return { status: 404 as const };

      let role: "owner" | "editor" | "viewer" | null = null;
      if (note.userId === access.user.id) {
        role = "owner";
      } else {
        const [member] = await tx
          .select({
            role: noteMembers.role,
            revokedAt: noteMembers.revokedAt,
          })
          .from(noteMembers)
          .where(
            and(
              eq(noteMembers.noteId, note.id),
              eq(noteMembers.userId, access.user.id),
            ),
          )
          .limit(1);
        role = member && !member.revokedAt ? member.role : null;
      }

      if (role !== "owner" && role !== "editor") {
        return { status: 403 as const };
      }
      if (note.deletedAt || note.purgedAt) {
        return {
          status: 409 as const,
          reason: "note_deleted",
          noteId: note.id,
          state: note.yjsState ? encodeDocumentState(note.yjsState) : null,
          version: note.documentVersion,
          content: note.content,
          role,
        };
      }
      if (parsed.data.baseVersion === 0 && note.documentVersion > 0) {
        return {
          status: 409 as const,
          reason: "document_exists",
          noteId: note.id,
          state: note.yjsState ? encodeDocumentState(note.yjsState) : null,
          version: note.documentVersion,
          content: note.content,
          role,
        };
      }

      let applied: ReturnType<typeof applyDocumentUpdate>;
      try {
        // A version-0 document is bootstrapped with a complete snapshot, so
        // the Markdown mirror must not be merged into it as a second history.
        applied = applyDocumentUpdate(
          note.documentVersion === 0 ? null : note.yjsState,
          update,
        );
      } catch {
        return { status: 400 as const };
      }
      if (applied.state.byteLength > MAX_DOCUMENT_BYTES) {
        return { status: 413 as const };
      }

      const now = new Date();
      const [saved] = await tx
        .update(notes)
        .set({
          yjsState: applied.state,
          content: applied.text,
          documentVersion: sql`${notes.documentVersion} + 1`,
          updatedAt: now,
          seq,
        })
        .where(eq(notes.id, note.id))
        .returning();

      if (!saved) return { status: 404 as const };
      return {
        status: 200 as const,
        noteId: saved.id,
        state: encodeDocumentState(applied.state),
        version: saved.documentVersion,
        content: applied.text,
        title: saved.title,
        role,
      };
    });

    if (result.status === 404) {
      return Response.json({ error: "note_not_found" }, { status: 404 });
    }
    if (result.status === 403) {
      return Response.json({ error: "forbidden" }, { status: 403 });
    }
    if (result.status === 400) {
      return Response.json(
        { error: "invalid_document_update" },
        { status: 400 },
      );
    }
    if (result.status === 413) {
      return Response.json({ error: "document_too_large" }, { status: 413 });
    }
    if (result.status === 409) {
      return Response.json(result, { status: 409 });
    }
    return Response.json(result);
  } catch (error) {
    console.error("Failed to save note document", error);
    return Response.json({ error: "document_save_failed" }, { status: 500 });
  }
}
