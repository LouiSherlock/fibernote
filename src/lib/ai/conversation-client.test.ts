import { describe, expect, it } from "vitest";
import { buildAiConversationSaveRequest } from "@/lib/ai/conversation-client";
import type { FibernoteUIMessage } from "@/lib/ai/note-tools";

function message(
  id: string,
  role: "user" | "assistant",
): FibernoteUIMessage {
  return {
    id,
    role,
    parts: [{ type: "text", text: id }],
  } as FibernoteUIMessage;
}

describe("buildAiConversationSaveRequest", () => {
  it("keeps only maps for existing messages and strips ephemeral image URLs", () => {
    const payload = buildAiConversationSaveRequest({
      conversationId: "conv-1",
      messages: [message("u1", "user"), message("a1", "assistant")],
      messageAttachments: {
        u1: [
          {
            id: "file-1",
            name: "spec.md",
            content: "# Spec",
            chars: 6,
            truncated: false,
          },
        ],
        orphan: [
          {
            id: "file-2",
            name: "orphan.txt",
            content: "orphan",
            chars: 6,
            truncated: false,
          },
        ],
      },
      messageImages: {
        u1: [
          {
            id: "image-1",
            name: "shot.png",
            key: "ai-images/u1/shot.png",
            url: "https://storage.test/signed",
            mediaType: "image/png",
            size: 1234,
          },
        ],
        orphan: [],
      },
    });

    expect(payload.conversationId).toBe("conv-1");
    expect(payload.messages).toEqual([
      { id: "u1", role: "user", parts: [{ type: "text", text: "u1" }] },
      { id: "a1", role: "assistant", parts: [{ type: "text", text: "a1" }] },
    ]);
    expect(Object.keys(payload.messageAttachments)).toEqual(["u1"]);
    expect(payload.messageImages).toEqual({
      u1: [
        {
          id: "image-1",
          name: "shot.png",
          key: "ai-images/u1/shot.png",
          mediaType: "image/png",
          size: 1234,
        },
      ],
    });
  });

  it("drops unsupported message roles", () => {
    const payload = buildAiConversationSaveRequest({
      conversationId: null,
      messages: [
        { id: "s1", role: "system", parts: [] } as unknown as FibernoteUIMessage,
        message("u1", "user"),
      ],
      messageAttachments: {},
      messageImages: {},
    });

    expect(payload.messages.map((item) => item.id)).toEqual(["u1"]);
  });
});
