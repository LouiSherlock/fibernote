import { z } from "zod";
import { requireUser, unauthorized } from "@/lib/session";
import { moveNotes, workspaceErrorResponse } from "@/lib/workspace-server";

const batchMoveSchema = z.object({
  ids: z.array(z.string().uuid()).min(1).max(1000),
  folderId: z.string().uuid(),
});

export async function POST(request: Request) {
  const user = await requireUser(request);
  if (!user) return unauthorized();

  const parsed = batchMoveSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success) {
    return Response.json({ error: "invalid_note" }, { status: 400 });
  }

  try {
    const count = await moveNotes(user.id, parsed.data.ids, parsed.data.folderId);
    return Response.json({ ok: true, count });
  } catch (error) {
    return workspaceErrorResponse(error);
  }
}
