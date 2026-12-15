import { z } from "zod";
import { requireUser, unauthorized } from "@/lib/session";
import { trashNotes, workspaceErrorResponse } from "@/lib/workspace-server";

const batchDeleteSchema = z.object({
  ids: z.array(z.string().uuid()).min(1).max(1000),
});

export async function POST(request: Request) {
  const user = await requireUser(request);
  if (!user) return unauthorized();

  const parsed = batchDeleteSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success) {
    return Response.json({ error: "invalid_note" }, { status: 400 });
  }

  try {
    const count = await trashNotes(user.id, parsed.data.ids);
    return Response.json({ ok: true, count });
  } catch (error) {
    return workspaceErrorResponse(error);
  }
}
