import { z } from "zod";
import { requireUser, unauthorized } from "@/lib/session";
import { listWorkspaceNotes, workspaceErrorResponse } from "@/lib/workspace-server";

const querySchema = z.string().trim().min(1).max(200);

// Keep the previous endpoint as a small compatibility alias. New clients use
// the cache-keyed GET /api/notes list endpoint.
export async function GET(request: Request) {
  const user = await requireUser(request);
  if (!user) return unauthorized();

  const url = new URL(request.url);
  const query = querySchema.safeParse(url.searchParams.get("q") ?? "");
  if (!query.success) {
    return Response.json({ error: "invalid_query" }, { status: 400 });
  }
  const trashParam = url.searchParams.get("trash");
  const trash = trashParam === "1" || trashParam === "true";

  try {
    const notes = await listWorkspaceNotes(user.id, {
      trash,
      query: query.data,
    });
    return Response.json(notes, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return workspaceErrorResponse(error);
  }
}
