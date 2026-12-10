import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { noteMembers, notes } from "@/db/schema";
import { db } from "@/lib/db";
import { requireNoteAccess } from "@/lib/note-access";
import { nextSyncSeq } from "@/lib/sync-seq";

const noteIdSchema = z.string().uuid();
const roleSchema = z.object({
  role: z.enum(["editor", "viewer"]),
});

type RouteParams = {
  params: Promise<{ id: string; userId: string }>;
};

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

async function bumpNote(tx: Transaction, noteId: string) {
  const seq = await nextSyncSeq(tx);
  await tx.update(notes).set({ seq }).where(eq(notes.id, noteId));
}

export async function PATCH(request: Request, { params }: RouteParams) {
  const { id, userId } = await params;
  if (!noteIdSchema.safeParse(id).success) {
    return Response.json({ error: "invalid_note_id" }, { status: 400 });
  }
  const access = await requireNoteAccess(request, id, "manage");
  if (!access.ok) return access.response;
  if (userId === access.note.userId) {
    return Response.json({ error: "cannot_change_owner" }, { status: 400 });
  }

  const body: unknown = await request.json().catch(() => null);
  const parsed = roleSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "invalid_role" }, { status: 400 });
  }

  const updated = await db.transaction(async (tx) => {
    const [member] = await tx
      .update(noteMembers)
      .set({ role: parsed.data.role, updatedAt: new Date() })
      .where(
        and(
          eq(noteMembers.noteId, id),
          eq(noteMembers.userId, userId),
        ),
      )
      .returning();
    if (!member) return null;
    await bumpNote(tx, id);
    return member;
  });

  if (!updated) {
    return Response.json({ error: "member_not_found" }, { status: 404 });
  }
  return Response.json({
    member: { userId, role: updated.role },
  });
}

export async function DELETE(request: Request, { params }: RouteParams) {
  const { id, userId } = await params;
  if (!noteIdSchema.safeParse(id).success) {
    return Response.json({ error: "invalid_note_id" }, { status: 400 });
  }
  const access = await requireNoteAccess(request, id, "manage");
  if (!access.ok) return access.response;
  if (userId === access.note.userId) {
    return Response.json({ error: "cannot_remove_owner" }, { status: 400 });
  }

  const revoked = await db.transaction(async (tx) => {
    const [member] = await tx
      .update(noteMembers)
      .set({ revokedAt: new Date(), updatedAt: new Date() })
      .where(
        and(
          eq(noteMembers.noteId, id),
          eq(noteMembers.userId, userId),
          isNull(noteMembers.revokedAt),
        ),
      )
      .returning();
    if (!member) return null;
    await bumpNote(tx, id);
    return member;
  });

  if (!revoked) {
    return Response.json({ error: "member_not_found" }, { status: 404 });
  }
  return Response.json({ removed: true });
}
