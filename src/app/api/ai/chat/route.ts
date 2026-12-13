import { validateUIMessages } from "ai";
import { parseAiChatRequest, streamAssistantReply } from "@/lib/ai/assist";
import { AiError, toErrorBody } from "@/lib/ai/errors";
import { checkAiRateLimit } from "@/lib/ai/rate-limit";
import { readModel } from "@/lib/ai/settings";
import { requireNoteAccess } from "@/lib/note-access";
import { requireUser, unauthorized } from "@/lib/session";

export const maxDuration = 60;

export async function POST(request: Request) {
  const user = await requireUser(request);
  if (!user) return unauthorized();

  const limit = checkAiRateLimit(user.id);
  if (limit.limited) {
    return Response.json(
      {
        error: "AI 使用有点频繁，请稍后再试。",
        code: "rate_limited",
      },
      {
        status: 429,
        headers: { "Retry-After": String(limit.retryAfter) },
      },
    );
  }

  try {
    const body = await request.json().catch(() => null);
    const input = parseAiChatRequest(body);

    // Defense in depth: the client sends the current draft, but only notes the
    // user may read are allowed as conversation context.
    if (input.noteId) {
      const access = await requireNoteAccess(request, input.noteId, "read");
      if (!access.ok) return access.response;
    }

    let messages;
    try {
      messages = await validateUIMessages({ messages: input.messages });
    } catch {
      throw new AiError("invalid-request", "对话内容无效。");
    }

    const model = readModel({ model: input.model });
    const result = await streamAssistantReply({
      messages,
      note: input.note,
      model,
      signal: request.signal,
    });

    return result.toUIMessageStreamResponse({
      onError: (error) => toErrorBody(error).body.error,
    });
  } catch (error) {
    const { status, body: errorBody } = toErrorBody(error);
    return Response.json(errorBody, { status });
  }
}
