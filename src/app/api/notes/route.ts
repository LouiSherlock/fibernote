import { z } from "zod";
import { requireUser, unauthorized } from "@/lib/session";
import {
  createNote,
  listWorkspaceNotes,
  workspaceErrorResponse,
} from "@/lib/workspace-server";

const createSchema = z.object({
  folderId: z.string().uuid().optional(),
  title: z.string().max(500).default(""),
  content: z.string().max(1_000_000).default(""),
  tagIds: z.array(z.string().uuid()).max(50).default([]),
});

const noteListQuerySchema = z.object({
  folderId: z.string().uuid().optional(),
  tagId: z.string().uuid().optional(),
  pinned: z.enum(["true", "false"]).optional(),
  trash: z.enum(["true", "false"]).default("false"),
  q: z.string().trim().max(200).default(""),
});

export async function GET(request: Request) {
  const user = await requireUser(request);
  if (!user) return unauthorized();

  const params = new URL(request.url).searchParams;
  const parsed = noteListQuerySchema.safeParse({
    folderId: params.get("folderId") ?? undefined,
    tagId: params.get("tagId") ?? undefined,
    pinned: params.get("pinned") ?? undefined,
    trash: params.get("trash") ?? "false",
    q: params.get("q") ?? "",
  });
  if (!parsed.success) {
    return Response.json({ error: "invalid_note_query" }, { status: 400 });
  }

  try {
    const notes = await listWorkspaceNotes(user.id, {
      folderId: parsed.data.folderId,
      tagId: parsed.data.tagId,
      pinned:
        parsed.data.pinned === undefined
          ? undefined
          : parsed.data.pinned === "true",
      query: parsed.data.q,
      trash: parsed.data.trash === "true",
    });
    return Response.json(notes, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return workspaceErrorResponse(error);
  }
}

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
