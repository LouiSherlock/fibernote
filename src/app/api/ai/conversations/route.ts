import { parseSaveAiConversationRequest } from "@/lib/ai/conversation-request";
import {
  AiConversationError,
  clearAiConversations,
  createAiConversation,
  listAiConversations,
} from "@/lib/ai/conversation-server";
import { requireUser, unauthorized } from "@/lib/session";

function errorResponse(error: unknown) {
  if (error instanceof AiConversationError) {
    return Response.json({ error: error.code }, { status: error.status });
  }
  console.error("AI conversation request failed", error);
  return Response.json({ error: "server_error" }, { status: 500 });
}

export async function GET(request: Request) {
  const user = await requireUser(request);
  if (!user) return unauthorized();

  try {
    const conversations = await listAiConversations(user.id);
    return Response.json(
      { conversations },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  const user = await requireUser(request);
  if (!user) return unauthorized();

  const parsed = await parseSaveAiConversationRequest(request);
  if (!parsed.ok) return parsed.response;

  try {
    const conversation = await createAiConversation(user.id, parsed.data);
    return Response.json({ conversation }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(request: Request) {
  const user = await requireUser(request);
  if (!user) return unauthorized();

  try {
    await clearAiConversations(user.id);
    return new Response(null, { status: 204 });
  } catch (error) {
    return errorResponse(error);
  }
}
