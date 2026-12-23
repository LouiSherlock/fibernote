import { describe, expect, it, vi } from "vitest";
import {
  createNoteToolRuntime,
  type NoteToolPort,
  type NoteToolTurnContext,
} from "@/lib/ai/note-tool-runtime";

function makeContext(
  overrides: Partial<NoteToolTurnContext> = {},
): NoteToolTurnContext {
  return {
    turnId: "turn-1",
    noteId: "current-1",
    noteFolderId: "folder-1",
    activeFolderId: "folder-1",
    userText: "继续写",
    ...overrides,
  };
}

function makePort(overrides: Partial<NoteToolPort> = {}): NoteToolPort {
  return {
    createNote: vi.fn(async () => ({
      noteId: "created-1",
      folderId: "folder-1",
      title: "新笔记",
    })),
    appendDraft: vi.fn(),
    replaceDraft: vi.fn(),
    searchNotes: vi.fn(async () => [
      {
        noteId: SEARCHED_ID,
        title: "搜到的笔记",
        folderId: "folder-1",
        folderName: "默认",
        updatedAt: "2026-01-01T00:00:00.000Z",
        isPinned: false,
        tagIds: [],
        tagNames: [],
      },
    ]),
    readNote: vi.fn(async (noteId: string) => ({
      noteId,
      title: "笔记",
      folderId: "folder-1",
      content: "正文",
    })),
    listNotes: vi.fn(async () => []),
    setNotePinned: vi.fn(async (noteId: string, isPinned: boolean) => ({
      noteId,
      title: "笔记",
      isPinned,
    })),
    listFolders: vi.fn(async () => []),
    listTags: vi.fn(async () => []),
    moveNote: vi.fn(),
    deleteNote: vi.fn(),
    restoreNotes: vi.fn(async () => []),
    restoreAllTrash: vi.fn(async () => []),
    addTags: vi.fn(),
    removeTags: vi.fn(),
    createTag: vi.fn(),
    createFolder: vi.fn(),
    renameFolder: vi.fn(),
    deleteFolder: vi.fn(),
    renameTag: vi.fn(),
    deleteTag: vi.fn(),
    openNote: vi.fn(),
    ...overrides,
  } as unknown as NoteToolPort;
}

const CURRENT_ID = "00000000-0000-4000-8000-0000000000c1";
const ATTACHED_ID = "00000000-0000-4000-8000-0000000000a2";
const SECRET_ID = "00000000-0000-4000-8000-0000000000e3";
const SEARCHED_ID = "00000000-0000-4000-8000-000000000059";

describe("note tool runtime cancellation and read scope", () => {
  it("skips queued tools from an earlier queue after reset()", async () => {
    let releaseFirst!: () => void;
    const firstGate = new Promise<void>((resolve) => {
      releaseFirst = resolve;
    });
    const appendDraft = vi.fn();
    const port = makePort({
      createNote: vi.fn(async () => {
        await firstGate;
        return { noteId: "n1", folderId: "f1", title: "慢笔记" };
      }),
      appendDraft,
    });
    const runtime = createNoteToolRuntime();
    const context = makeContext();

    const slow = runtime.run(
      { toolCallId: "t1", toolName: "create_note", input: { content: "A" } },
      context,
      port,
    );
    const queuedAppend = runtime.run(
      {
        toolCallId: "t2",
        toolName: "append_to_current_note",
        input: { content: "不应写入" },
      },
      context,
      port,
    );

    // Let the queue start the first task, then reset before it finishes.
    await Promise.resolve();
    runtime.reset();
    releaseFirst();

    await slow;
    await expect(queuedAppend).rejects.toMatchObject({ name: "AbortError" });
    expect(appendDraft).not.toHaveBeenCalled();
  });

  it("does not execute queued tasks of a cancelled turn", async () => {
    const appendDraft = vi.fn();
    const port = makePort({ appendDraft });
    const runtime = createNoteToolRuntime();
    const context = makeContext();

    const first = runtime.run(
      {
        toolCallId: "t1",
        toolName: "append_to_current_note",
        input: { content: "一" },
      },
      context,
      port,
    );
    runtime.cancelTurn(context.turnId);

    await expect(first).rejects.toMatchObject({ name: "AbortError" });
    expect(appendDraft).not.toHaveBeenCalled();
  });

  it("blocks pre-aborted signals before touching draft or port", async () => {
    const controller = new AbortController();
    controller.abort();
    const port = makePort();
    const runtime = createNoteToolRuntime();

    await expect(
      runtime.run(
        {
          toolCallId: "t1",
          toolName: "append_to_current_note",
          input: { content: "x" },
        },
        makeContext({ signal: controller.signal }),
        port,
      ),
    ).rejects.toMatchObject({ name: "AbortError" });
    expect(port.appendDraft).not.toHaveBeenCalled();
  });

  it("restricts read_note to attached or discovered notes and gates live drafts", async () => {
    const readNote = vi.fn(async (noteId: string) => ({
      noteId,
      title: "笔记",
      folderId: "f1",
      content: "正文",
    }));
    const port = makePort({ readNote });
    const runtime = createNoteToolRuntime();
    const context = makeContext({
      noteId: CURRENT_ID,
      allowLiveDraft: true,
      allowedReadNoteIds: [CURRENT_ID, ATTACHED_ID],
      discoveredNoteIds: new Set<string>(),
    });

    await expect(
      runtime.run(
        { toolCallId: "r1", toolName: "read_note", input: { noteId: SECRET_ID } },
        context,
        port,
      ),
    ).rejects.toThrow("只能读取本轮已附加");
    expect(readNote).not.toHaveBeenCalled();

    // Current attached note can receive allowLiveDraft=true.
    await runtime.run(
      { toolCallId: "r2", toolName: "read_note", input: { noteId: CURRENT_ID } },
      context,
      port,
    );
    expect(readNote).toHaveBeenLastCalledWith(
      CURRENT_ID,
      expect.objectContaining({ allowLiveDraft: true }),
    );

    // Another attached note must not receive allowLiveDraft.
    await runtime.run(
      { toolCallId: "r3", toolName: "read_note", input: { noteId: ATTACHED_ID } },
      context,
      port,
    );
    expect(readNote).toHaveBeenLastCalledWith(
      ATTACHED_ID,
      expect.objectContaining({ allowLiveDraft: false }),
    );

    // Searching a note makes its id discoverable for subsequent read_note.
    await runtime.run(
      {
        toolCallId: "s1",
        toolName: "search_notes",
        input: { query: "搜到的", limit: 5 },
      },
      context,
      port,
    );
    await runtime.run(
      {
        toolCallId: "r4",
        toolName: "read_note",
        input: { noteId: SEARCHED_ID },
      },
      context,
      port,
    );
    expect(readNote).toHaveBeenLastCalledWith(
      SEARCHED_ID,
      expect.objectContaining({ allowLiveDraft: false }),
    );
  });
});
