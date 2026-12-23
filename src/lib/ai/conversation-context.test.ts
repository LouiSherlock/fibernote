import { describe, expect, it } from "vitest";
import type { ModelMessage } from "ai";
import {
  MAX_MODEL_CONTEXT_MESSAGES,
  selectModelContextWindow,
} from "@/lib/ai/conversation-context";

function turnMessages(turn: number): ModelMessage[] {
  return [
    { role: "user", content: `问题 ${turn}` },
    {
      role: "assistant",
      content: [
        {
          type: "tool-call",
          toolCallId: `call-${turn}`,
          toolName: "read_note",
          input: { noteId: `note-${turn}` },
        },
      ],
    },
    {
      role: "tool",
      content: [
        {
          type: "tool-result",
          toolCallId: `call-${turn}`,
          toolName: "read_note",
          output: { type: "text", value: `正文 ${turn}` },
        },
      ],
    },
    { role: "assistant", content: `回答 ${turn}` },
  ];
}

describe("selectModelContextWindow", () => {
  it("returns messages unchanged when under the limit", () => {
    const messages = [{ role: "user" as const, content: "hi" }];
    expect(selectModelContextWindow(messages, 40)).toBe(messages);
  });

  it("cuts on a user boundary so no orphan tool results remain", () => {
    const messages: ModelMessage[] = [];
    for (let turn = 1; turn <= 25; turn++) messages.push(...turnMessages(turn));

    const windowed = selectModelContextWindow(messages, MAX_MODEL_CONTEXT_MESSAGES);
    expect(windowed.length).toBeLessThanOrEqual(MAX_MODEL_CONTEXT_MESSAGES);
    expect(windowed[0].role).toBe("user");
    expect(windowed.at(-1)).toEqual({ role: "assistant", content: "回答 25" });

    // Every tool result in the window must be preceded by its tool call.
    const seenCalls = new Set<string>();
    for (const message of windowed) {
      if (message.role === "assistant" && Array.isArray(message.content)) {
        for (const part of message.content) {
          if (part.type === "tool-call") seenCalls.add(part.toolCallId);
        }
      }
      if (message.role === "tool" && Array.isArray(message.content)) {
        for (const part of message.content) {
          if (part.type === "tool-result") {
            expect(seenCalls.has(part.toolCallId)).toBe(true);
          }
        }
      }
    }
  });
});
