import { z } from "zod";
import {
  AiConversationError,
  deleteCurrentAiConversations,
  getCurrentAiConversation,
  saveCurrentAiConversation,
} from "@/lib/ai/conversation-server";
import { saveAiConversationSchema } from "@/lib/ai/conversation-schema";
import { requireNoteAccess } from "@/lib/note-access";

const noteIdSchema = z.string().uuid();
const MAX_CONVERSATION_BODY_BYTES = 8 * 1024 * 1024;

type RouteParams = { params: Promise<{ id: string }> };

function errorResponse(error: unknown) {
  if (error instanceof AiConversationError) {
    return Response.json({ error: error.code }, { status: error.status });
  }
  console.error("AI conversation request failed", error);
  return Response.json({ error: "server_error" }, { status: 500 });
}

export async function GET(request: Request, { params }: RouteParams) {
  const { id } = await params;
  if (!noteIdSchema.safeParse(id).success) {
    return Response.json({ error: "invalid_note_id" }, { status: 400 });
  }

  const access = await requireNoteAccess(request, id, "read");
  if (!access.ok) return access.response;

  try {
    const conversation = await getCurrentAiConversation(access.user.id, id);
    return Response.json(
      { conversation },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PUT(request: Request, { params }: RouteParams) {
  const { id } = await params;
  if (!noteIdSchema.safeParse(id).success) {
    return Response.json({ error: "invalid_note_id" }, { status: 400 });
  }

  const access = await requireNoteAccess(request, id, "read");
  if (!access.ok) return access.response;

  const raw = await request.text();
  if (raw.length > MAX_CONVERSATION_BODY_BYTES) {
    return Response.json({ error: "conversation_too_large" }, { status: 413 });
  }

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return Response.json({ error: "invalid_conversation" }, { status: 400 });
  }

  const parsed = saveAiConversationSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "invalid_conversation" }, { status: 400 });
  }

  try {
    const conversation = await saveCurrentAiConversation(
      access.user.id,
      id,
      parsed.data,
    );
    return Response.json({ conversation });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(request: Request, { params }: RouteParams) {
  const { id } = await params;
  if (!noteIdSchema.safeParse(id).success) {
    return Response.json({ error: "invalid_note_id" }, { status: 400 });
  }

  const access = await requireNoteAccess(request, id, "read");
  if (!access.ok) return access.response;

  try {
    await deleteCurrentAiConversations(access.user.id, id);
    return new Response(null, { status: 204 });
  } catch (error) {
    return errorResponse(error);
  }
}
