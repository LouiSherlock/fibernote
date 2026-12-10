import { and, asc, eq, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { user } from "@/db/auth-schema";
import { noteMembers, notes } from "@/db/schema";
import { db } from "@/lib/db";
import { requireNoteAccess } from "@/lib/note-access";
import { nextSyncSeq } from "@/lib/sync-seq";

const noteIdSchema = z.string().uuid();
const inviteSchema = z.object({
  email: z.string().trim().email(),
  role: z.enum(["editor", "viewer"]),
});

type RouteParams = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: RouteParams) {
  const { id } = await params;
  if (!noteIdSchema.safeParse(id).success) {
    return Response.json({ error: "invalid_note_id" }, { status: 400 });
  }
  const access = await requireNoteAccess(request, id, "read");
  if (!access.ok) return access.response;

  const [owner] = await db
    .select({ id: user.id, name: user.name, email: user.email })
    .from(user)
    .where(eq(user.id, access.note.userId))
    .limit(1);

  const rows = await db
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
      role: noteMembers.role,
      createdAt: noteMembers.createdAt,
    })
    .from(noteMembers)
    .innerJoin(user, eq(user.id, noteMembers.userId))
    .where(
      and(eq(noteMembers.noteId, id), isNull(noteMembers.revokedAt)),
    )
    .orderBy(asc(noteMembers.createdAt));

  return Response.json({
    owner: owner
      ? { ...owner, role: "owner" as const }
      : null,
    members: rows,
    canManage: access.role === "owner",
    role: access.role,
  });
}

export async function POST(request: Request, { params }: RouteParams) {
  const { id } = await params;
  if (!noteIdSchema.safeParse(id).success) {
    return Response.json({ error: "invalid_note_id" }, { status: 400 });
  }
  const access = await requireNoteAccess(request, id, "manage");
  if (!access.ok) return access.response;

  const body: unknown = await request.json().catch(() => null);
  const parsed = inviteSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "invalid_invite" }, { status: 400 });
  }

  const [target] = await db
    .select({ id: user.id, name: user.name, email: user.email })
    .from(user)
    .where(
      sql`lower(${user.email}) = lower(${parsed.data.email})`,
    )
    .limit(1);
  if (!target) {
    return Response.json({ error: "user_not_found" }, { status: 404 });
  }
  if (target.id === access.note.userId) {
    return Response.json({ error: "cannot_share_with_owner" }, { status: 400 });
  }

  const now = new Date();
  await db.transaction(async (tx) => {
    await tx
      .insert(noteMembers)
      .values({
        noteId: id,
        userId: target.id,
        role: parsed.data.role,
        invitedBy: access.user.id,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [noteMembers.noteId, noteMembers.userId],
        set: {
          role: parsed.data.role,
          invitedBy: access.user.id,
          revokedAt: null,
          updatedAt: now,
        },
      });
    const seq = await nextSyncSeq(tx);
    await tx
      .update(notes)
      .set({ seq })
      .where(eq(notes.id, id));
  });

  return Response.json({
    member: { ...target, role: parsed.data.role },
  });
}
