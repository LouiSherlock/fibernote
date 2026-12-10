import { z } from "zod";
import { requireUser, unauthorized } from "@/lib/session";
import {
  deleteFolder,
  renameFolder,
  workspaceErrorResponse,
} from "@/lib/workspace-server";

const idSchema = z.string().uuid();
const folderSchema = z.object({
  name: z.string().trim().min(1).max(50),
});

type RouteParams = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: RouteParams) {
  const user = await requireUser(request);
  if (!user) return unauthorized();

  const { id } = await params;
  const parsed = folderSchema.safeParse(await request.json().catch(() => null));
  if (!idSchema.safeParse(id).success || !parsed.success) {
    return Response.json({ error: "invalid_folder" }, { status: 400 });
  }

  try {
    return Response.json(await renameFolder(user.id, id, parsed.data.name));
  } catch (error) {
    return workspaceErrorResponse(error);
  }
}

export async function DELETE(request: Request, { params }: RouteParams) {
  const user = await requireUser(request);
  if (!user) return unauthorized();

  const { id } = await params;
  if (!idSchema.safeParse(id).success) {
    return Response.json({ error: "invalid_folder" }, { status: 400 });
  }

  try {
    await deleteFolder(user.id, id);
    return Response.json({ ok: true });
  } catch (error) {
    return workspaceErrorResponse(error);
  }
}
