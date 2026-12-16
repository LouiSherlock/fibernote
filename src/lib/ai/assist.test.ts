import { describe, expect, it } from "vitest";
import { parseAiChatRequest } from "@/lib/ai/assist";

const noteId = "1f0a4f6e-0f0e-4f28-9b0c-1a2b3c4d5e6f";
const otherNoteId = "22222222-2222-4222-8222-222222222222";

describe("parseAiChatRequest", () => {
  it("accepts attached note IDs without note contents", () => {
    const input = parseAiChatRequest({
      attachedNoteIds: [noteId],
      model: "deepseek-v4.1-flash",
      messages: [
        {
          id: "m1",
          role: "user",
          parts: [{ type: "text", text: "总结一下" }],
        },
      ],
    });

    expect(input.attachedNoteIds).toEqual([noteId]);
    expect(input.messages).toHaveLength(1);
  });

  it("accepts a conversation without attached notes", () => {
    const input = parseAiChatRequest({
      messages: [
        {
          id: "m1",
          role: "user",
          parts: [{ type: "text", text: "你好" }],
        },
      ],
    });

    expect(input.attachedNoteIds).toBeUndefined();
  });

  it("deduplicates attached note IDs", () => {
    const input = parseAiChatRequest({
      attachedNoteIds: [noteId, otherNoteId, noteId],
      messages: [
        {
          id: "m1",
          role: "user",
          parts: [{ type: "text", text: "结合笔记回答" }],
        },
      ],
    });

    expect(input.attachedNoteIds).toEqual([noteId, otherNoteId]);
  });

  it("rejects an empty history and invalid note ids", () => {
    expect(() => parseAiChatRequest({ messages: [] })).toThrow();
    expect(() =>
      parseAiChatRequest({
        attachedNoteIds: ["not-a-uuid"],
        messages: [{ id: "m1", role: "user", parts: [] }],
      }),
    ).toThrow();
  });

  it("rejects too many attached note IDs", () => {
    expect(() =>
      parseAiChatRequest({
        attachedNoteIds: Array.from(
          { length: 10 },
          (_, index) =>
            `00000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
        ),
        messages: [{ id: "m1", role: "user", parts: [] }],
      }),
    ).toThrow();
  });
});
