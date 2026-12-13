import { describe, expect, it } from "vitest";
import {
  appendNoteContent,
  deriveNoteTitle,
  resolveFolder,
} from "@/lib/ai/note-tool-utils";
import type { Folder } from "@/lib/workspace-types";

const folders: Folder[] = [
  { id: "default-id", name: "默认文件夹", isDefault: true },
  { id: "work-id", name: "工作", isDefault: false },
];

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
