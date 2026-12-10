import { requireUser, unauthorized } from "@/lib/session";
import { emptyTrash, workspaceErrorResponse } from "@/lib/workspace-server";

export async function POST(request: Request) {
  const user = await requireUser(request);
  if (!user) return unauthorized();

  try {
    await emptyTrash(user.id);
    return Response.json({ ok: true });
  } catch (error) {
    return workspaceErrorResponse(error);
  }
}
