import { describe, expect, it } from "vitest";
import type { FibernoteUIMessage } from "@/lib/ai/note-tools";
import {
  deletedNoteIdsInMessages,
  hasPendingCurrentNoteWrite,
  toolStatuses,
} from "@/components/notes/ai/ai-chat-utils";

const NOTE_ID = "11111111-1111-4111-8111-111111111111";

function makeMessage(parts: unknown[]): FibernoteUIMessage {
  return {
    id: "message-1",
    role: "assistant",
    parts,
  } as unknown as FibernoteUIMessage;
}

function toolPart(toolName: string, output: Record<string, unknown>) {
  return {
    type: `tool-${toolName}`,
    toolCallId: `call-${toolName}`,
    state: "output-available",
    input: {},
    output,
  };
}

describe("hasPendingCurrentNoteWrite", () => {
  function pendingToolPart(toolName: string, state = "input-streaming") {
    return {
      type: `tool-${toolName}`,
      toolCallId: `call-${toolName}`,
      state,
      input: {},
    };
  }

  function hasWrite(parts: unknown[]) {
    return hasPendingCurrentNoteWrite([makeMessage(parts)]);
  }

  it("is true while append or replace is streaming", () => {
    expect(hasWrite([pendingToolPart("append_to_current_note")])).toBe(true);
    expect(
      hasWrite([pendingToolPart("replace_current_note", "input-available")]),
    ).toBe(true);
  });

  it("is false for question-only and non-write tool activity", () => {
    expect(hasWrite([{ type: "text", text: "回答" }])).toBe(false);
    expect(
      hasWrite([
        pendingToolPart("read_note"),
        pendingToolPart("search_notes"),
      ]),
    ).toBe(false);
    expect(hasWrite([pendingToolPart("create_note")])).toBe(false);
  });

  it("is false once the write tool has finished", () => {
    expect(
      hasWrite([
        toolPart("append_to_current_note", { noteId: NOTE_ID, saved: false }),
      ]),
    ).toBe(false);
    expect(
      hasWrite([
        {
          ...pendingToolPart("replace_current_note"),
          state: "output-error",
        },
      ]),
    ).toBe(false);
  });
});

describe("toolStatuses", () => {
  it("does not expose an open action for read_note results", () => {
    const message = makeMessage([
      toolPart("read_note", {
        noteId: NOTE_ID,
        title: "参考笔记",
        folderId: "folder-1",
        content: "正文",
      }),
    ]);

    const [row] = toolStatuses(message, new Map(), Date.now());

    expect(row.noteId).toBeUndefined();
    expect(row.folderId).toBeUndefined();
  });

  it("does not expose an open action for delete_note results", () => {
    const message = makeMessage([
      toolPart("delete_note", {
        noteId: NOTE_ID,
        title: "待删除笔记",
        trashed: true,
      }),
    ]);

    const [row] = toolStatuses(message, new Map(), Date.now());

    expect(row.noteId).toBeUndefined();
    expect(deletedNoteIdsInMessages([message]).has(NOTE_ID)).toBe(true);
  });

  it("hides open actions for notes deleted later in the conversation", () => {
    const readMessage = makeMessage([
      toolPart("move_note", {
        noteId: NOTE_ID,
        title: "已删除笔记",
        folderId: "folder-1",
        folderName: "工作",
      }),
    ]);
    const deleteMessage = makeMessage([
      toolPart("delete_note", {
        noteId: NOTE_ID,
        title: "已删除笔记",
        trashed: true,
      }),
    ]);
    const messages = [readMessage, deleteMessage];
    const deletedNoteIds = deletedNoteIdsInMessages(messages);

    const [visibleRow] = toolStatuses(
      readMessage,
      new Map(),
      Date.now(),
      new Set(),
    );
    const [deletedRow] = toolStatuses(
      readMessage,
      new Map(),
      Date.now(),
      deletedNoteIds,
    );

    expect(visibleRow.noteId).toBe(NOTE_ID);
    expect(deletedRow.noteId).toBeUndefined();
  });
});
