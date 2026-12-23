import { describe, expect, it } from "vitest";
import {
  failPendingToolParts,
  getAssistantMessageStatus,
  hasPendingAssistantToolParts,
  settleAbortedMessageParts,
  settleConversationToolParts,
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

describe("pending tool part convergence", () => {
  it("converts input-available and input-streaming parts to output-error", () => {
    const parts = [
      { type: "tool-read_note", state: "input-available", toolCallId: "a", input: {} },
      { type: "dynamic-tool", toolName: "search_notes", state: "input-streaming", toolCallId: "b" },
      { type: "tool-read_note", state: "output-available", toolCallId: "c", output: { ok: true } },
      { type: "text", text: "保留文本" },
    ];
    const result = failPendingToolParts(parts, "已停止");
    expect(result[0]).toMatchObject({ state: "output-error", errorText: "已停止" });
    expect(result[1]).toMatchObject({ state: "output-error", errorText: "已停止" });
    expect(result[2]).toEqual(parts[2]);
    expect(result[3]).toEqual(parts[3]);
    expect(hasPendingAssistantToolParts([{ role: "assistant", parts: result }])).toBe(false);
  });

  it("ignores tool parts on non-assistant roles when checking busy state", () => {
    const forgedUser = [
      {
        role: "user",
        parts: [{ type: "tool-read_note", state: "input-available", toolCallId: "x" }],
      },
    ];
    expect(hasPendingAssistantToolParts(forgedUser)).toBe(false);
    const settled = settleConversationToolParts(forgedUser, "中断");
    expect(settled).toEqual(forgedUser);
  });
});
