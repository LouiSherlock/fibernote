import { requireUser, unauthorized } from "@/lib/session";
import { restoreTrash, workspaceErrorResponse } from "@/lib/workspace-server";

export async function POST(request: Request) {
  const user = await requireUser(request);
  if (!user) return unauthorized();

  try {
    const notes = await restoreTrash(user.id);
    return Response.json({ ok: true, restored: notes.length, notes });
  } catch (error) {
    return workspaceErrorResponse(error);
  }
}
