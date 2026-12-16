import { describe, expect, it } from "vitest";
import {
  createNoteTools,
  createReadOnlyNoteTools,
} from "@/lib/ai/note-tools";
import {
  appendNoteContent,
  deriveNoteTitle,
  resolveCreateFolder,
  resolveFolder,
} from "@/lib/ai/note-tool-utils";
import type { Folder } from "@/lib/workspace-types";

const folders: Folder[] = [
  { id: "default-id", name: "默认笔记", isDefault: true },
  { id: "work-id", name: "工作", isDefault: false },
];

describe("note tools", () => {
  it("exposes note management in edit tools and only reading in ask tools", () => {
    const tools = Object.keys(createNoteTools({ canEditCurrentNote: false }));
    expect(tools).toContain("delete_note");
    expect(tools).toContain("restore_note");
    expect(tools).toContain("list_notes");
    expect(tools).toContain("read_notes");
    expect(tools).toContain("set_note_pinned");
    expect(tools).toContain("create_folder");
    expect(tools).toContain("rename_tag");
    expect(Object.keys(createReadOnlyNoteTools())).toEqual([
      "read_note",
      "read_notes",
    ]);
  });
});

describe("appendNoteContent", () => {
  it("adds a blank line between existing and new content", () => {
    expect(appendNoteContent("第一段\n", "\n第二段\n")).toBe(
      "第一段\n\n第二段",
    );
  });

  it("returns the addition when the note is empty", () => {
    expect(appendNoteContent("  ", "新内容")).toBe("新内容");
  });
});

describe("deriveNoteTitle", () => {
  it("prefers an explicit title", () => {
    expect(deriveNoteTitle("# 标题", "指定标题")).toBe("指定标题");
  });

  it("uses the first level-1 heading", () => {
    expect(deriveNoteTitle("## 二级\n\n# 一级标题\n正文", undefined)).toBe(
      "一级标题",
    );
  });

  it("falls back to a timestamped title", () => {
    expect(
      deriveNoteTitle("正文", undefined, new Date("2026-12-13T06:30:00Z")),
    ).toContain("AI 笔记 ·");
  });
});

describe("resolveCreateFolder", () => {
  it("keeps the active folder when the model fills in the default folder", () => {
    expect(
      resolveCreateFolder(folders, "默认笔记", "work-id", "work-id", "总结这个"),
    ).toBe(folders[1]);
  });

  it("honors a folder the user actually named", () => {
    expect(
      resolveCreateFolder(
        folders,
        "工作",
        "default-id",
        "default-id",
        "新建到工作文件夹里",
      ),
    ).toBe(folders[1]);
  });

  it("ignores a folder the model invented", () => {
    expect(
      resolveCreateFolder(
        folders,
        "工作",
        "default-id",
        "default-id",
        "整理一下这篇笔记",
      ),
    ).toBe(folders[0]);
  });

  it("allows the default folder when the user names it", () => {
    expect(
      resolveCreateFolder(
        folders,
        "默认笔记",
        "work-id",
        "work-id",
        "放到默认笔记",
      ),
    ).toBe(folders[0]);
  });

  it("uses the active folder when no folder is passed", () => {
    expect(
      resolveCreateFolder(folders, undefined, "work-id", "default-id", "总结"),
    ).toBe(folders[1]);
  });
});

describe("resolveFolder", () => {
  it("matches a folder name case-insensitively", () => {
    expect(resolveFolder(folders, " 工作 ")?.id).toBe("work-id");
  });

  it("falls back to the requested folder then the default", () => {
    expect(resolveFolder(folders, "不存在", "work-id")?.id).toBe("work-id");
    expect(resolveFolder(folders, undefined, "missing")?.id).toBe(
      "default-id",
    );
  });
});
