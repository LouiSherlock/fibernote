import { z } from "zod";
import { parseSaveAiConversationRequest } from "@/lib/ai/conversation-request";
import {
  AiConversationError,
  deleteAiConversation,
  getAiConversation,
  saveAiConversation,
} from "@/lib/ai/conversation-server";
import { requireUser, unauthorized } from "@/lib/session";

const conversationIdSchema = z.string().uuid();

type RouteParams = { params: Promise<{ id: string }> };

function errorResponse(error: unknown) {
  if (error instanceof AiConversationError) {
    return Response.json({ error: error.code }, { status: error.status });
  }
  console.error("AI conversation request failed", error);
  return Response.json({ error: "server_error" }, { status: 500 });
}

export async function GET(request: Request, { params }: RouteParams) {
  const user = await requireUser(request);
  if (!user) return unauthorized();

  const { id } = await params;
  if (!conversationIdSchema.safeParse(id).success) {
    return Response.json({ error: "invalid_conversation_id" }, { status: 400 });
  }

  try {
    const conversation = await getAiConversation(user.id, id);
    if (!conversation) {
      return Response.json(
        { error: "conversation_not_found" },
        { status: 404 },
      );
    }
    return Response.json(
      { conversation },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PUT(request: Request, { params }: RouteParams) {
  const user = await requireUser(request);
  if (!user) return unauthorized();

  const { id } = await params;
  if (!conversationIdSchema.safeParse(id).success) {
    return Response.json({ error: "invalid_conversation_id" }, { status: 400 });
  }

  const parsed = await parseSaveAiConversationRequest(request);
  if (!parsed.ok) return parsed.response;

  try {
    const conversation = await saveAiConversation(user.id, id, parsed.data);
    return Response.json({ conversation });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(request: Request, { params }: RouteParams) {
  const user = await requireUser(request);
  if (!user) return unauthorized();

  const { id } = await params;
  if (!conversationIdSchema.safeParse(id).success) {
    return Response.json({ error: "invalid_conversation_id" }, { status: 400 });
  }

  try {
    await deleteAiConversation(user.id, id);
    return new Response(null, { status: 204 });
  } catch (error) {
    return errorResponse(error);
  }
}
