import { describe, expect, it } from "vitest";
import { parseAiChatRequest } from "@/lib/ai/assist";

const noteId = "1f0a4f6e-0f0e-4f28-9b0c-1a2b3c4d5e6f";
const otherNoteId = "22222222-2222-4222-8222-222222222222";
const conversation = {
  conversationId: "33333333-3333-4333-8333-333333333333",
  assistantMessageId: "44444444-4444-4444-8444-444444444444",
};

describe("parseAiChatRequest", () => {
  it("accepts attached note metadata without note contents", () => {
    const input = parseAiChatRequest({
      ...conversation,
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
    expect(input.conversationId).toBe(conversation.conversationId);
    expect(input.assistantMessageId).toBe(conversation.assistantMessageId);
    expect(input.messages).toHaveLength(1);
  });

  it("accepts a conversation without attached notes", () => {
    const input = parseAiChatRequest({
      ...conversation,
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

  it("accepts persistence metadata for the current user turn", () => {
    const input = parseAiChatRequest({
      ...conversation,
      messageAttachments: [
        {
          id: "attachment-1",
          name: "spec.md",
          content: "# Plan",
          chars: 6,
          truncated: false,
        },
      ],
      messageImages: [
        {
          id: "image-1",
          name: "diagram.png",
          key: "ai-images/user-1/diagram.png",
          mediaType: "image/png",
          size: 1024,
        },
      ],
      messages: [
        {
          id: "m1",
          role: "user",
          parts: [{ type: "text", text: "看看附件" }],
        },
      ],
    });

    expect(input.messageAttachments?.[0]?.id).toBe("attachment-1");
    expect(input.messageImages?.[0]?.key).toBe(
      "ai-images/user-1/diagram.png",
    );
  });

  it("requires stable UUIDs and validates persisted attachment metadata", () => {
    expect(() =>
      parseAiChatRequest({
        ...conversation,
        assistantMessageId: "not-a-uuid",
        messages: [{ id: "m1", role: "user", parts: [] }],
      }),
    ).toThrow();
    expect(() =>
      parseAiChatRequest({
        ...conversation,
        messageAttachments: [
          { id: "attachment-1", name: "spec.md", content: "# Plan" },
        ],
        messages: [{ id: "m1", role: "user", parts: [] }],
      }),
    ).toThrow();
  });

  it("deduplicates attached notes by id", () => {
    const input = parseAiChatRequest({
      ...conversation,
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
        ...conversation,
        attachedNotes: [{ id: "not-a-uuid", title: "笔记" }],
        messages: [{ id: "m1", role: "user", parts: [] }],
      }),
    ).toThrow();
    expect(() =>
      parseAiChatRequest({
        ...conversation,
        attachedNotes: [{ id: noteId, title: "标".repeat(501) }],
        messages: [{ id: "m1", role: "user", parts: [] }],
      }),
    ).toThrow();
  });

  it("rejects too many attached notes", () => {
    expect(() =>
      parseAiChatRequest({
        ...conversation,
        attachedNotes: Array.from({ length: 10 }, (_, index) => ({
          id: `00000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
          title: `笔记 ${index + 1}`,
        })),
        messages: [{ id: "m1", role: "user", parts: [] }],
      }),
    ).toThrow();
  });
});
