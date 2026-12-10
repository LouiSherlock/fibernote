import { getWorkspace, workspaceErrorResponse } from "@/lib/workspace-server";
import { requireUser, unauthorized } from "@/lib/session";

export async function GET(request: Request) {
  const user = await requireUser(request);
  if (!user) return unauthorized();

  try {
    return Response.json(await getWorkspace(user.id), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return workspaceErrorResponse(error);
  }
}
