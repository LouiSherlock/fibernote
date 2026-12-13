import { describe, expect, it } from "vitest";
import { parseAiChatRequest } from "@/lib/ai/assist";

const noteId = "1f0a4f6e-0f0e-4f28-9b0c-1a2b3c4d5e6f";

describe("parseAiChatRequest", () => {
  it("accepts a note conversation", () => {
    const input = parseAiChatRequest({
      noteId,
      note: { title: "周会记录", content: "下周完成登录页。" },
      model: "deepseek-v4.1-flash",
      messages: [
        {
          id: "m1",
          role: "user",
          parts: [{ type: "text", text: "总结一下" }],
        },
      ],
    });

    expect(input.noteId).toBe(noteId);
    expect(input.note?.title).toBe("周会记录");
    expect(input.messages).toHaveLength(1);
  });

  it("accepts a conversation without a note", () => {
    const input = parseAiChatRequest({
      messages: [
        {
          id: "m1",
          role: "user",
          parts: [{ type: "text", text: "你好" }],
        },
      ],
    });

    expect(input.noteId).toBeUndefined();
    expect(input.note).toBeUndefined();
  });

  it("rejects an empty history and invalid note ids", () => {
    expect(() => parseAiChatRequest({ messages: [] })).toThrow();
    expect(() =>
      parseAiChatRequest({
        noteId: "not-a-uuid",
        messages: [{ id: "m1", role: "user", parts: [] }],
      }),
    ).toThrow();
  });
});
