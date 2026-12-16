import {
  saveAiConversationSchema,
  type SaveAiConversationInput,
} from "@/lib/ai/conversation-schema";

const MAX_CONVERSATION_BODY_BYTES = 8 * 1024 * 1024;

export async function parseSaveAiConversationRequest(
  request: Request,
): Promise<
  | { ok: true; data: SaveAiConversationInput }
  | { ok: false; response: Response }
> {
  const raw = await request.text();
  if (raw.length > MAX_CONVERSATION_BODY_BYTES) {
    return {
      ok: false,
      response: Response.json(
        { error: "conversation_too_large" },
        { status: 413 },
      ),
    };
  }

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return {
      ok: false,
      response: Response.json(
        { error: "invalid_conversation" },
        { status: 400 },
      ),
    };
  }

  const parsed = saveAiConversationSchema.safeParse(body);
  if (!parsed.success) {
    return {
      ok: false,
      response: Response.json(
        { error: "invalid_conversation" },
        { status: 400 },
      ),
    };
  }
  return { ok: true, data: parsed.data };
}
