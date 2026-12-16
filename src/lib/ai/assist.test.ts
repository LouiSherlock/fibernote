import { describe, expect, it } from "vitest";
import { parseAiChatRequest } from "@/lib/ai/assist";

const noteId = "1f0a4f6e-0f0e-4f28-9b0c-1a2b3c4d5e6f";
const otherNoteId = "22222222-2222-4222-8222-222222222222";

describe("parseAiChatRequest", () => {
  it("accepts attached note metadata without note contents", () => {
    const input = parseAiChatRequest({
      attachedNotes: [{ id: noteId, title: "周会记录" }],
      model: "deepseek-v4.1-flash",
      messages: [
        {
          id: "m1",
          role: "user",
          parts: [{ type: "text", text: "总结一下" }],
        },
      ],
    });

    expect(input.attachedNotes).toEqual([{ id: noteId, title: "周会记录" }]);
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

    expect(input.attachedNotes).toBeUndefined();
  });

  it("deduplicates attached notes by id", () => {
    const input = parseAiChatRequest({
      attachedNotes: [
        { id: noteId, title: "第一篇" },
        { id: otherNoteId, title: "第二篇" },
        { id: noteId, title: "重复" },
      ],
      messages: [
        {
          id: "m1",
          role: "user",
          parts: [{ type: "text", text: "结合笔记回答" }],
        },
      ],
    });

    expect(input.attachedNotes).toEqual([
      { id: noteId, title: "第一篇" },
      { id: otherNoteId, title: "第二篇" },
    ]);
  });

  it("rejects an empty history, invalid note ids and oversized titles", () => {
    expect(() => parseAiChatRequest({ messages: [] })).toThrow();
    expect(() =>
      parseAiChatRequest({
        attachedNotes: [{ id: "not-a-uuid", title: "笔记" }],
        messages: [{ id: "m1", role: "user", parts: [] }],
      }),
    ).toThrow();
    expect(() =>
      parseAiChatRequest({
        attachedNotes: [{ id: noteId, title: "标".repeat(501) }],
        messages: [{ id: "m1", role: "user", parts: [] }],
      }),
    ).toThrow();
  });

  it("rejects too many attached notes", () => {
    expect(() =>
      parseAiChatRequest({
        attachedNotes: Array.from({ length: 10 }, (_, index) => ({
          id: `00000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
          title: `笔记 ${index + 1}`,
        })),
        messages: [{ id: "m1", role: "user", parts: [] }],
      }),
    ).toThrow();
  });
});
