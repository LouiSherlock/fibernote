import { z } from "zod";
import { requireUser, unauthorized } from "@/lib/session";
import { createFolder, workspaceErrorResponse } from "@/lib/workspace-server";

const folderSchema = z.object({
  name: z.string().trim().min(1).max(50),
});

export async function POST(request: Request) {
  const user = await requireUser(request);
  if (!user) return unauthorized();

  const parsed = folderSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "invalid_folder" }, { status: 400 });
  }

  try {
    return Response.json(await createFolder(user.id, parsed.data.name), {
      status: 201,
    });
  } catch (error) {
    return workspaceErrorResponse(error);
  }
}
