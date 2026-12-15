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
    ...overrides,
  };
}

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
});
