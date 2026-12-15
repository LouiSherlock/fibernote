import { z } from "zod";
import { requireNoteAccess } from "@/lib/note-access";
import {
  toNote,
  trashNote,
  updateNote,
  workspaceErrorResponse,
} from "@/lib/workspace-server";

const noteIdSchema = z.string().uuid();
const updateSchema = z.object({
  folderId: z.string().uuid().optional(),
  title: z.string().max(500).optional(),
  content: z.string().max(1_000_000).optional(),
  tagIds: z.array(z.string().uuid()).max(50).optional(),
  isPinned: z.boolean().optional(),
});

type RouteParams = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: RouteParams) {
  const { id } = await params;
  if (!noteIdSchema.safeParse(id).success) {
    return Response.json({ error: "invalid_note_id" }, { status: 400 });
  }

  const access = await requireNoteAccess(request, id, "read");
  if (!access.ok) return access.response;

  return Response.json(toNote(access.note, access.role), {
    headers: { "Cache-Control": "no-store" },
  });
}

export async function PUT(request: Request, { params }: RouteParams) {
  const { id } = await params;
  if (!noteIdSchema.safeParse(id).success) {
    return Response.json({ error: "invalid_note_id" }, { status: 400 });
  }

  const access = await requireNoteAccess(request, id, "write");
  if (!access.ok) return access.response;

  const parsed = updateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "invalid_note" }, { status: 400 });
  }

  try {
    return Response.json(await updateNote(access, parsed.data));
  } catch (error) {
    return workspaceErrorResponse(error);
  }
}

export async function DELETE(request: Request, { params }: RouteParams) {
  const { id } = await params;
  if (!noteIdSchema.safeParse(id).success) {
    return Response.json({ error: "invalid_note_id" }, { status: 400 });
  }

  const access = await requireNoteAccess(request, id, "manage");
  if (!access.ok) return access.response;

  try {
    await trashNote(access);
    return Response.json({ ok: true });
  } catch (error) {
    return workspaceErrorResponse(error);
  }
}
