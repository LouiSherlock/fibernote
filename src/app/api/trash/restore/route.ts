import { z } from "zod";
import { requireUser, unauthorized } from "@/lib/session";
import {
  restoreTrash,
  restoreTrashNotes,
  workspaceErrorResponse,
} from "@/lib/workspace-server";

const restoreRequestSchema = z.object({
  noteIds: z
    .array(z.string().uuid())
    .min(1)
    .max(50)
    .transform((ids) => Array.from(new Set(ids))),
});

export async function POST(request: Request) {
  const user = await requireUser(request);
  if (!user) return unauthorized();

  const body = await request.json().catch(() => null);
  if (body !== null) {
    const parsed = restoreRequestSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json({ error: "invalid_note_ids" }, { status: 400 });
    }
    try {
      const notes = await restoreTrashNotes(user.id, parsed.data.noteIds);
      return Response.json({ ok: true, restored: notes.length, notes });
    } catch (error) {
      return workspaceErrorResponse(error);
    }
  }

  try {
    const notes = await restoreTrash(user.id);
    return Response.json({ ok: true, restored: notes.length, notes });
  } catch (error) {
    return workspaceErrorResponse(error);
  }
}
