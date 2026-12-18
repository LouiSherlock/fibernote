import { describe, expect, it } from "vitest";
import { parseSaveAiConversationRequest } from "@/lib/ai/conversation-request";
import { saveAiConversationSchema } from "@/lib/ai/conversation-schema";

describe("save AI conversation validation", () => {
  it("rejects duplicate message ids inside one conversation", () => {
    const result = saveAiConversationSchema.safeParse({
      messages: [
        { id: "same-id", role: "user", parts: [] },
        { id: "same-id", role: "assistant", parts: [] },
      ],
    });
    expect(result.success).toBe(false);
  });

  it("accepts unique message ids", () => {
    const result = saveAiConversationSchema.safeParse({
      messages: [
        { id: "user-1", role: "user", parts: [] },
        { id: "assistant-1", role: "assistant", parts: [] },
      ],
    });
    expect(result.success).toBe(true);
  });

  it("returns a client error instead of throwing for duplicate ids", async () => {
    const request = new Request("http://localhost/api/ai/conversations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        messages: [
          { id: "same-id", role: "user", parts: [] },
          { id: "same-id", role: "assistant", parts: [] },
        ],
      }),
    });
    const parsed = await parseSaveAiConversationRequest(request);
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) {
      expect(parsed.response.status).toBe(400);
      await expect(parsed.response.json()).resolves.toEqual({
        error: "invalid_conversation",
      });
    }
  });
});
