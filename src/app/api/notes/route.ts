import { z } from "zod";
import { requireUser, unauthorized } from "@/lib/session";
import { createNote, workspaceErrorResponse } from "@/lib/workspace-server";

const createSchema = z.object({
  folderId: z.string().uuid().optional(),
  title: z.string().max(500).default(""),
  content: z.string().max(1_000_000).default(""),
  tagIds: z.array(z.string().uuid()).max(50).default([]),
});

export async function POST(request: Request) {
  const user = await requireUser(request);
  if (!user) return unauthorized();

  const parsed = createSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return Response.json({ error: "invalid_note" }, { status: 400 });
  }

  try {
    return Response.json(await createNote(user.id, parsed.data), { status: 201 });
  } catch (error) {
    return workspaceErrorResponse(error);
  }
}
