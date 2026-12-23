import { z } from "zod";
import {
  AiConversationError,
  rollbackAiChatTurn,
} from "@/lib/ai/conversation-server";
import { requireUser, unauthorized } from "@/lib/session";

const conversationIdSchema = z.string().uuid();
const rollbackSchema = z.object({
  userMessageId: z.string().min(1).max(200),
  assistantMessageId: z.string().min(1).max(200).optional(),
});

type RouteParams = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: RouteParams) {
  const user = await requireUser(request);
  if (!user) return unauthorized();

  const { id } = await params;
  if (!conversationIdSchema.safeParse(id).success) {
    return Response.json({ error: "invalid_conversation_id" }, { status: 400 });
  }

  const parsed = rollbackSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success) {
    return Response.json({ error: "invalid_conversation" }, { status: 400 });
  }

  try {
    const result = await rollbackAiChatTurn({
      userId: user.id,
      conversationId: id,
      userMessageId: parsed.data.userMessageId,
      ...(parsed.data.assistantMessageId
        ? { assistantMessageId: parsed.data.assistantMessageId }
        : {}),
    });
    return Response.json(result, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    if (error instanceof AiConversationError) {
      return Response.json({ error: error.code }, { status: error.status });
    }
    console.error("AI conversation rollback failed", error);
    return Response.json({ error: "server_error" }, { status: 500 });
  }
}
