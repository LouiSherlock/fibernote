import { z } from "zod";
import { requireUser, unauthorized } from "@/lib/session";
import {
  deleteTag,
  updateTag,
  workspaceErrorResponse,
} from "@/lib/workspace-server";

const idSchema = z.string().uuid();
const tagSchema = z.object({
  name: z.string().trim().min(1).max(50),
  color: z.string().regex(/^#[0-9a-f]{6}$/i).nullable().default(null),
});

type RouteParams = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: RouteParams) {
  const user = await requireUser(request);
  if (!user) return unauthorized();

  const { id } = await params;
  const parsed = tagSchema.safeParse(await request.json().catch(() => null));
  if (!idSchema.safeParse(id).success || !parsed.success) {
    return Response.json({ error: "invalid_tag" }, { status: 400 });
  }

  try {
    return Response.json(await updateTag(user.id, id, parsed.data));
  } catch (error) {
    return workspaceErrorResponse(error);
  }
}

export async function DELETE(request: Request, { params }: RouteParams) {
  const user = await requireUser(request);
  if (!user) return unauthorized();

  const { id } = await params;
  if (!idSchema.safeParse(id).success) {
    return Response.json({ error: "invalid_tag" }, { status: 400 });
  }

  try {
    await deleteTag(user.id, id);
    return Response.json({ ok: true });
  } catch (error) {
    return workspaceErrorResponse(error);
  }
}
