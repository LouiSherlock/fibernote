import { describe, expect, it, vi } from "vitest";
import {
  MAX_READ_NOTE_CHARS,
  MAX_READ_NOTES_TOTAL_CHARS,
  createNoteToolRuntime,
  type NoteToolPort,
  type NoteToolTurnContext,
} from "@/lib/ai/note-tool-runtime";

function makeContext(
  overrides: Partial<NoteToolTurnContext> = {},
): NoteToolTurnContext {
  return {
    turnId: "turn-1",
    noteId: "note-1",
    noteFolderId: "folder-default",
    activeFolderId: "folder-work",
    userText: "帮我处理笔记",
    ...overrides,
  };
}

function makePort(overrides: Partial<NoteToolPort> = {}): NoteToolPort {
  return {
    createNote: vi.fn(async () => ({
      noteId: "created-1",
      folderId: "folder-work",
      title: "新笔记",
    })),
    appendDraft: vi.fn(),
    replaceDraft: vi.fn(),
    searchNotes: vi.fn(async () => []),
    readNote: vi.fn(async () => ({
      noteId: "note-1",
      title: "笔记",
      folderId: "folder-work",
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
    moveNote: vi.fn(async () => ({
      noteId: "note-1",
      title: "笔记",
      folderId: "folder-work",
      folderName: "工作",
    })),
    deleteNote: vi.fn(async (noteId: string) => ({
      noteId,
      title: "笔记",
    })),
    restoreNotes: vi.fn(async (noteIds: string[]) =>
      noteIds.map((noteId) => ({
        noteId,
        title: "笔记",
      })),
    ),
    restoreAllTrash: vi.fn(async () => []),
    addTags: vi.fn(async () => ({
      noteId: "note-1",
      title: "笔记",
      tagIds: [],
      tagNames: [],
    })),
    removeTags: vi.fn(async () => ({
      noteId: "note-1",
      title: "笔记",
      tagIds: [],
      tagNames: [],
    })),
    createTag: vi.fn(async (name: string) => ({
      tagId: "tag-1",
      name,
    })),
    createFolder: vi.fn(async (name: string) => ({
      folderId: "folder-new",
      name,
      isDefault: false,
    })),
    renameFolder: vi.fn(async (_folder: string, name: string) => ({
      folderId: "folder-1",
      name,
      isDefault: false,
    })),
    deleteFolder: vi.fn(async (folder: string) => ({
      folderId: "folder-1",
      name: folder,
    })),
    renameTag: vi.fn(async (_tag: string, name: string) => ({
      tagId: "tag-1",
      name,
    })),
    deleteTag: vi.fn(async (tag: string) => ({
      tagId: "tag-1",
      name: tag,
    })),
    openNote: vi.fn(async () => ({
      noteId: "note-1",
      folderId: "folder-work",
      title: "笔记",
    })),
    ...overrides,
  };
}

const NOTE_ID = "11111111-1111-4111-8111-111111111111";

describe("createNoteToolRuntime", () => {
  it("executes draft tools against the note captured for the turn", async () => {
    const port = makePort();
    const runtime = createNoteToolRuntime();

    const result = await runtime.run(
      {
        toolCallId: "call-append",
        toolName: "append_to_current_note",
        input: { content: "追加内容" },
      },
      makeContext(),
      port,
    );

    expect(port.appendDraft).toHaveBeenCalledWith("note-1", "追加内容");
    expect(result).toEqual({ noteId: "note-1", saved: false });
  });

  it("serializes executions in arrival order", async () => {
    const order: string[] = [];
    const port = makePort({
      appendDraft: vi.fn((_noteId, content) => {
        order.push(`start:${content}`);
      }),
      replaceDraft: vi.fn((_noteId, content) => {
        order.push(`replace:${content}`);
      }),
    });
    const runtime = createNoteToolRuntime();
    const context = makeContext();

    await Promise.all([
      runtime.run(
        {
          toolCallId: "call-1",
          toolName: "append_to_current_note",
          input: { content: "一" },
        },
        context,
        port,
      ),
      runtime.run(
        {
          toolCallId: "call-2",
          toolName: "replace_current_note",
          input: { content: "二" },
        },
        context,
        port,
      ),
    ]);

    expect(order).toEqual(["start:一", "replace:二"]);
  });

  it("folds duplicate create calls within one turn into one creation", async () => {
    const createNote = vi.fn(async () => ({
      noteId: "created-1",
      folderId: "folder-work",
      title: "标题",
    }));
    const port = makePort({ createNote });
    const runtime = createNoteToolRuntime();
    const context = makeContext();
    const input = { content: "# 标题\n正文" };

    const [first, second] = await Promise.all([
      runtime.run(
        { toolCallId: "call-1", toolName: "create_note", input },
        context,
        port,
      ),
      runtime.run(
        { toolCallId: "call-2", toolName: "create_note", input },
        context,
        port,
      ),
    ]);

    expect(createNote).toHaveBeenCalledTimes(1);
    expect(first).toEqual(second);
  });

  it("does not dedupe creates across different user turns", async () => {
    const createNote = vi.fn(async () => ({
      noteId: crypto.randomUUID(),
      folderId: "folder-work",
      title: "标题",
    }));
    const port = makePort({ createNote });
    const runtime = createNoteToolRuntime();
    const input = { content: "# 标题\n正文" };

    await runtime.run(
      { toolCallId: "call-1", toolName: "create_note", input },
      makeContext({ turnId: "turn-1" }),
      port,
    );
    await runtime.run(
      { toolCallId: "call-2", toolName: "create_note", input },
      makeContext({ turnId: "turn-2" }),
      port,
    );

    expect(createNote).toHaveBeenCalledTimes(2);
  });

  it("deletes a failed create signature so a retry can succeed", async () => {
    const createNote = vi
      .fn<NoteToolPort["createNote"]>()
      .mockRejectedValueOnce(new Error("网络错误"))
      .mockResolvedValueOnce({
        noteId: "created-1",
        folderId: "folder-work",
        title: "标题",
      });
    const port = makePort({ createNote });
    const runtime = createNoteToolRuntime();
    const context = makeContext();
    const input = { content: "正文" };

    await expect(
      runtime.run(
        { toolCallId: "call-1", toolName: "create_note", input },
        context,
        port,
      ),
    ).rejects.toThrow("网络错误");
    await expect(
      runtime.run(
        { toolCallId: "call-2", toolName: "create_note", input },
        context,
        port,
      ),
    ).resolves.toMatchObject({ noteId: "created-1" });
    expect(createNote).toHaveBeenCalledTimes(2);
  });

  it("rejects draft tools when no editable note is open", async () => {
    const port = makePort();
    const runtime = createNoteToolRuntime();

    await expect(
      runtime.run(
        {
          toolCallId: "call-1",
          toolName: "replace_current_note",
          input: { content: "新正文" },
        },
        makeContext({ noteId: null }),
        port,
      ),
    ).rejects.toThrow("当前没有打开可写入的笔记。");
  });

  it("rejects invalid tool input", async () => {
    const port = makePort();
    const runtime = createNoteToolRuntime();

    await expect(
      runtime.run(
        {
          toolCallId: "call-1",
          toolName: "append_to_current_note",
          input: { content: "" },
        },
        makeContext(),
        port,
      ),
    ).rejects.toThrow("工具参数无效。");
  });

  it("searches notes with the requested limit", async () => {
    const searchNotes = vi.fn(async () => [
      {
        noteId: "note-1",
        title: "笔记",
        folderId: "folder-work",
        folderName: "工作",
        updatedAt: "2026-12-15T08:00:00.000Z",
        isPinned: false,
        tagIds: [],
        tagNames: [],
      },
    ]);
    const port = makePort({ searchNotes });
    const runtime = createNoteToolRuntime();

    const result = await runtime.run(
      {
        toolCallId: "call-search",
        toolName: "search_notes",
        input: { query: "笔记", limit: 3 },
      },
      makeContext(),
      port,
    );

    expect(searchNotes).toHaveBeenCalledWith("笔记", 3, false, undefined);
    expect(result).toMatchObject({ notes: [{ noteId: "note-1" }] });
  });

  it("searches the trash when requested", async () => {
    const searchNotes = vi.fn(async () => [
      {
        noteId: "note-trashed",
        title: "回收站笔记",
        folderId: "folder-work",
        folderName: "工作",
        updatedAt: "2026-12-15T08:00:00.000Z",
        isPinned: false,
        tagIds: [],
        tagNames: [],
        trashed: true,
      },
    ]);
    const port = makePort({ searchNotes });
    const runtime = createNoteToolRuntime();

    const result = await runtime.run(
      {
        toolCallId: "call-search-trash",
        toolName: "search_notes",
        input: { query: "回收站", trash: true },
      },
      makeContext(),
      port,
    );

    expect(searchNotes).toHaveBeenCalledWith("回收站", 8, true, undefined);
    expect(result).toMatchObject({
      notes: [{ noteId: "note-trashed", trashed: true }],
    });
  });

  it("truncates long note reads and reports the real character count", async () => {
    const content = "x".repeat(MAX_READ_NOTE_CHARS + 5);
    const port = makePort({
      readNote: vi.fn(async () => ({
        noteId: NOTE_ID,
        title: "长笔记",
        folderId: "folder-work",
        content,
      })),
    });
    const runtime = createNoteToolRuntime();

    const result = await runtime.run(
      {
        toolCallId: "call-read",
        toolName: "read_note",
        input: { noteId: NOTE_ID },
      },
      makeContext(),
      port,
    );

    expect(result).toMatchObject({
      noteId: NOTE_ID,
      chars: content.length,
      truncated: true,
    });
    expect((result as { content: string }).content).toHaveLength(
      MAX_READ_NOTE_CHARS,
    );
  });

  it("dispatches workspace tools to their real ports", async () => {
    const moveNote = vi.fn(async () => ({
      noteId: NOTE_ID,
      title: "笔记",
      folderId: "folder-work",
      folderName: "工作",
    }));
    const addTags = vi.fn(async () => ({
      noteId: NOTE_ID,
      title: "笔记",
      tagIds: ["tag-1"],
      tagNames: ["重要"],
    }));
    const deleteNote = vi.fn(async (noteId: string) => ({
      noteId,
      title: "待删除笔记",
    }));
    const createTag = vi.fn(async (name: string) => ({
      tagId: "tag-1",
      name,
    }));
    const openNote = vi.fn(async () => ({
      noteId: NOTE_ID,
      folderId: "folder-work",
      title: "笔记",
    }));
    const port = makePort({
      moveNote,
      deleteNote,
      addTags,
      createTag,
      openNote,
    });
    const runtime = createNoteToolRuntime();
    const context = makeContext();

    await runtime.run(
      {
        toolCallId: "call-move",
        toolName: "move_note",
        input: { noteId: NOTE_ID, folder: "工作" },
      },
      context,
      port,
    );
    await runtime.run(
      {
        toolCallId: "call-delete",
        toolName: "delete_note",
        input: { noteId: NOTE_ID },
      },
      context,
      port,
    );
    await runtime.run(
      {
        toolCallId: "call-tags",
        toolName: "add_tags",
        input: { noteId: NOTE_ID, tags: ["重要"] },
      },
      context,
      port,
    );
    await runtime.run(
      {
        toolCallId: "call-create-tag",
        toolName: "create_tag",
        input: { name: "闲聊" },
      },
      context,
      port,
    );
    await runtime.run(
      {
        toolCallId: "call-open",
        toolName: "open_note",
        input: { noteId: NOTE_ID },
      },
      context,
      port,
    );

    expect(moveNote).toHaveBeenCalledWith(NOTE_ID, "工作", undefined);
    expect(deleteNote).toHaveBeenCalledWith(NOTE_ID, undefined);
    expect(addTags).toHaveBeenCalledWith(NOTE_ID, ["重要"], undefined);
    expect(createTag).toHaveBeenCalledWith("闲聊", undefined);
    expect(openNote).toHaveBeenCalledWith(NOTE_ID, undefined);
  });

  it("reads multiple notes within a shared character budget", async () => {
    const noteIds = Array.from(
      { length: 7 },
      (_, index) =>
        `00000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
    );
    const content = "x".repeat(6000);
    const readNote = vi.fn(async (noteId: string) => ({
      noteId,
      title: `笔记 ${noteId.slice(-1)}`,
      folderId: "folder-work",
      content,
    }));
    const port = makePort({ readNote });
    const runtime = createNoteToolRuntime();

    const result = await runtime.run(
      {
        toolCallId: "call-read-many",
        toolName: "read_notes",
        input: { noteIds: [...noteIds, noteIds[0]] },
      },
      makeContext(),
      port,
    );

    const expectedLimit = Math.floor(MAX_READ_NOTES_TOTAL_CHARS / 7);
    expect(readNote).toHaveBeenCalledTimes(7);
    expect(result).toMatchObject({
      notes: noteIds.map((noteId) => ({
        noteId,
        chars: content.length,
        truncated: true,
      })),
    });
    for (const note of (result as { notes: { content: string }[] }).notes) {
      expect(note.content).toHaveLength(expectedLimit);
    }
  });

  it("dispatches list, pin, folder and tag management tools", async () => {
    const listNotes = vi.fn(async () => []);
    const setNotePinned = vi.fn(async (noteId: string, isPinned: boolean) => ({
      noteId,
      title: "置顶笔记",
      isPinned,
    }));
    const createFolder = vi.fn(async (name: string) => ({
      folderId: "folder-new",
      name,
      isDefault: false,
    }));
    const renameFolder = vi.fn(async (_folder: string, name: string) => ({
      folderId: "folder-1",
      name,
      isDefault: false,
    }));
    const deleteFolder = vi.fn(async (folder: string) => ({
      folderId: "folder-1",
      name: folder,
    }));
    const renameTag = vi.fn(async (_tag: string, name: string) => ({
      tagId: "tag-1",
      name,
    }));
    const deleteTag = vi.fn(async (tag: string) => ({
      tagId: "tag-1",
      name: tag,
    }));
    const port = makePort({
      listNotes,
      setNotePinned,
      createFolder,
      renameFolder,
      deleteFolder,
      renameTag,
      deleteTag,
    });
    const runtime = createNoteToolRuntime();
    const context = makeContext();

    const listResult = await runtime.run(
      {
        toolCallId: "call-list",
        toolName: "list_notes",
        input: { folder: "工作", pinned: true, limit: 10 },
      },
      context,
      port,
    );
    const pinResult = await runtime.run(
      {
        toolCallId: "call-pin",
        toolName: "set_note_pinned",
        input: { noteId: NOTE_ID, isPinned: true },
      },
      context,
      port,
    );
    await runtime.run(
      {
        toolCallId: "call-create-folder",
        toolName: "create_folder",
        input: { name: "新文件夹" },
      },
      context,
      port,
    );
    await runtime.run(
      {
        toolCallId: "call-rename-folder",
        toolName: "rename_folder",
        input: { folder: "工作", name: "项目" },
      },
      context,
      port,
    );
    const deleteFolderResult = await runtime.run(
      {
        toolCallId: "call-delete-folder",
        toolName: "delete_folder",
        input: { folder: "项目" },
      },
      context,
      port,
    );
    await runtime.run(
      {
        toolCallId: "call-rename-tag",
        toolName: "rename_tag",
        input: { tag: "旧标签", name: "新标签" },
      },
      context,
      port,
    );
    const deleteTagResult = await runtime.run(
      {
        toolCallId: "call-delete-tag",
        toolName: "delete_tag",
        input: { tag: "新标签" },
      },
      context,
      port,
    );

    expect(listNotes).toHaveBeenCalledWith(
      {
        folder: "工作",
        pinned: true,
        limit: 10,
      },
      undefined,
    );
    expect(listResult).toEqual({ notes: [] });
    expect(setNotePinned).toHaveBeenCalledWith(NOTE_ID, true, undefined);
    expect(pinResult).toEqual({
      noteId: NOTE_ID,
      title: "置顶笔记",
      isPinned: true,
    });
    expect(createFolder).toHaveBeenCalledWith("新文件夹", undefined);
    expect(renameFolder).toHaveBeenCalledWith("工作", "项目", undefined);
    expect(deleteFolder).toHaveBeenCalledWith("项目", undefined);
    expect(deleteFolderResult).toEqual({
      folderId: "folder-1",
      name: "项目",
      deleted: true,
    });
    expect(renameTag).toHaveBeenCalledWith("旧标签", "新标签", undefined);
    expect(deleteTag).toHaveBeenCalledWith("新标签", undefined);
    expect(deleteTagResult).toEqual({
      tagId: "tag-1",
      name: "新标签",
      deleted: true,
    });
  });

  it("returns a trash result when deleting a note", async () => {
    const deleteNote = vi.fn(async (noteId: string) => ({
      noteId,
      title: "待删除笔记",
    }));
    const port = makePort({ deleteNote });
    const runtime = createNoteToolRuntime();

    const result = await runtime.run(
      {
        toolCallId: "call-delete",
        toolName: "delete_note",
        input: { noteId: NOTE_ID },
      },
      makeContext(),
      port,
    );

    expect(deleteNote).toHaveBeenCalledWith(NOTE_ID, undefined);
    expect(result).toEqual({
      noteId: NOTE_ID,
      title: "待删除笔记",
      trashed: true,
    });
  });

  it("restores a single note from trash", async () => {
    const restoreNotes = vi.fn(async (noteIds: string[]) =>
      noteIds.map((noteId) => ({
        noteId,
        title: "恢复笔记",
      })),
    );
    const port = makePort({ restoreNotes });
    const runtime = createNoteToolRuntime();

    const result = await runtime.run(
      {
        toolCallId: "call-restore",
        toolName: "restore_note",
        input: { noteIds: [NOTE_ID] },
      },
      makeContext(),
      port,
    );

    expect(restoreNotes).toHaveBeenCalledWith([NOTE_ID], undefined);
    expect(result).toEqual({
      scope: "note",
      restored: 1,
      notes: [{ noteId: NOTE_ID, title: "恢复笔记" }],
    });
  });

  it("restores multiple specified notes from trash", async () => {
    const secondNoteId = "22222222-2222-4222-8222-222222222222";
    const restoreNotes = vi.fn(async (noteIds: string[]) =>
      noteIds.map((noteId, index) => ({
        noteId,
        title: `恢复笔记 ${index + 1}`,
      })),
    );
    const port = makePort({ restoreNotes });
    const runtime = createNoteToolRuntime();

    const result = await runtime.run(
      {
        toolCallId: "call-restore-many",
        toolName: "restore_note",
        input: { noteIds: [NOTE_ID, secondNoteId] },
      },
      makeContext(),
      port,
    );

    expect(restoreNotes).toHaveBeenCalledWith([NOTE_ID, secondNoteId], undefined);
    expect(result).toEqual({
      scope: "note",
      restored: 2,
      notes: [
        { noteId: NOTE_ID, title: "恢复笔记 1" },
        { noteId: secondNoteId, title: "恢复笔记 2" },
      ],
    });
  });

  it("restores all trashed notes", async () => {
    const restoreAllTrash = vi.fn(async () => [
      { noteId: NOTE_ID, title: "第一篇" },
      { noteId: "note-2", title: "第二篇" },
    ]);
    const port = makePort({ restoreAllTrash });
    const runtime = createNoteToolRuntime();

    const result = await runtime.run(
      {
        toolCallId: "call-restore-all",
        toolName: "restore_note",
        input: { all: true },
      },
      makeContext(),
      port,
    );

    expect(restoreAllTrash).toHaveBeenCalledTimes(1);
    expect(result).toEqual({
      scope: "all",
      restored: 2,
      notes: [
        { noteId: NOTE_ID, title: "第一篇" },
        { noteId: "note-2", title: "第二篇" },
      ],
    });
  });

  it("requires exactly one restore target", async () => {
    const runtime = createNoteToolRuntime();

    await expect(
      runtime.run(
        {
          toolCallId: "call-restore-invalid",
          toolName: "restore_note",
          input: { all: true, noteIds: [NOTE_ID] },
        },
        makeContext(),
        makePort(),
      ),
    ).rejects.toThrow("工具参数无效。");
  });
});
