import { z } from "zod";
import { requireUser, unauthorized } from "@/lib/session";
import { createTag, workspaceErrorResponse } from "@/lib/workspace-server";

const tagSchema = z.object({
  name: z.string().trim().min(1).max(50),
  color: z.string().regex(/^#[0-9a-f]{6}$/i).nullable().default(null),
});

export async function POST(request: Request) {
  const user = await requireUser(request);
  if (!user) return unauthorized();

  const parsed = tagSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "invalid_tag" }, { status: 400 });
  }

  try {
    return Response.json(await createTag(user.id, parsed.data), { status: 201 });
  } catch (error) {
    return workspaceErrorResponse(error);
  }
}
