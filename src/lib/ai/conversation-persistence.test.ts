import { describe, expect, it } from "vitest";
import {
  getAssistantMessageStatus,
  settleAbortedMessageParts,
} from "@/lib/ai/conversation-persistence";

describe("getAssistantMessageStatus", () => {
  const assistantMessage = {
    id: "assistant-1",
    role: "assistant",
    parts: [],
  };

  it("keeps a client-tool handoff open for its automatic continuation", () => {
    expect(
      getAssistantMessageStatus({
        isAborted: false,
        outcome: "completed",
        message: {
          ...assistantMessage,
          parts: [
            {
              type: "tool-read_note",
              state: "input-available",
              toolCallId: "tool-1",
              input: { noteId: "note-1" },
            },
          ],
        },
      }),
    ).toBe("waiting_for_tool");
  });

  it("marks a completed final answer as completed", () => {
    expect(
      getAssistantMessageStatus({
        isAborted: false,
        outcome: "completed",
        message: assistantMessage,
      }),
    ).toBe("completed");
    expect(
      getAssistantMessageStatus({
        isAborted: false,
        outcome: "completed",
        message: {
          ...assistantMessage,
          parts: [
            {
              type: "tool-read_note",
              state: "output-available",
              toolCallId: "tool-1",
              input: { noteId: "note-1" },
              output: "ok",
            },
          ],
        },
      }),
    ).toBe("completed");
  });

  it("preserves partial output as aborted or failed", () => {
    expect(
      getAssistantMessageStatus({
        isAborted: true,
        outcome: "aborted",
        message: assistantMessage,
      }),
    ).toBe("aborted");
    expect(
      getAssistantMessageStatus({
        isAborted: false,
        outcome: "failed",
        message: assistantMessage,
      }),
    ).toBe("failed");
    expect(
      getAssistantMessageStatus({
        isAborted: false,
        isCancelled: true,
        outcome: "unknown",
        message: assistantMessage,
      }),
    ).toBe("aborted");
  });
});

describe("settleAbortedMessageParts", () => {
  it("removes unfinished reasoning and tool inputs but preserves visible partial text", () => {
    const parts = [
      { type: "step-start" },
      {
        type: "reasoning",
        state: "streaming",
        text: "unfinished reasoning",
      },
      {
        type: "tool-create_note",
        state: "input-streaming",
        toolCallId: "tool-partial",
        rawInput: "{\"content\":\"unfinished",
      },
      { type: "text", state: "streaming", text: "partial answer" },
      {
        type: "tool-read_note",
        state: "input-available",
        toolCallId: "tool-ready",
        input: { noteId: "note-1" },
      },
      {
        type: "tool-read_note",
        state: "output-available",
        toolCallId: "tool-done",
        input: { noteId: "note-2" },
        output: { content: "ok" },
      },
    ];

    expect(settleAbortedMessageParts(parts)).toEqual([
      parts[0],
      { ...parts[3], state: "done" },
      parts[4],
      parts[5],
    ]);
  });
});
