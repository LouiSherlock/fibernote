import { z } from "zod";
import { requireNoteAccess } from "@/lib/note-access";
import { restoreNote, workspaceErrorResponse } from "@/lib/workspace-server";

const noteIdSchema = z.string().uuid();

type RouteParams = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: RouteParams) {
  const { id } = await params;
  if (!noteIdSchema.safeParse(id).success) {
    return Response.json({ error: "invalid_note_id" }, { status: 400 });
  }

  const access = await requireNoteAccess(request, id, "manage");
  if (!access.ok) return access.response;

  try {
    await restoreNote(access);
    return Response.json({ ok: true });
  } catch (error) {
    return workspaceErrorResponse(error);
  }
}
