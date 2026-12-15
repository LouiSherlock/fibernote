import { describe, expect, it } from "vitest";
import {
  MAX_NOTE_CONTEXT_CHARS,
  buildAttachmentContext,
  buildImageInstruction,
  buildNoteContext,
} from "@/lib/ai/prompts";

describe("buildNoteContext", () => {
  it("wraps the note title and body for the model", () => {
    const context = buildNoteContext({
      title: "周会记录",
      content: "下周完成登录页。",
    });

    expect(context).toContain("当前笔记标题：周会记录");
    expect(context).toContain("<note>");
    expect(context).toContain("下周完成登录页。");
    expect(context).toContain("</note>");
  });

  it("handles an empty title and body", () => {
    const context = buildNoteContext({ title: "   ", content: "" });

    expect(context).toContain("当前笔记标题：无标题笔记");
    expect(context).toContain("笔记正文为空");
  });

  it("returns nothing when no note is attached", () => {
    expect(buildNoteContext(null)).toBe("");
    expect(buildNoteContext(undefined)).toBe("");
  });

  it("includes the current note id when available", () => {
    const context = buildNoteContext(
      { title: "周会记录", content: "下周完成登录页。" },
      "11111111-1111-4111-8111-111111111111",
    );

    expect(context).toContain(
      "当前笔记 ID：11111111-1111-4111-8111-111111111111",
    );
  });

  it("provides the id even when the note body is not attached", () => {
    const context = buildNoteContext(
      null,
      "11111111-1111-4111-8111-111111111111",
    );

    expect(context).toContain(
      "当前打开的笔记 ID：11111111-1111-4111-8111-111111111111",
    );
  });

  it("truncates long notes and marks the cut", () => {
    const context = buildNoteContext({
      title: "长笔记",
      content: "a".repeat(MAX_NOTE_CONTEXT_CHARS + 100),
    });

    expect(context).toContain("以上仅为前一部分");
    expect(context.length).toBeLessThan(MAX_NOTE_CONTEXT_CHARS + 200);
  });
});

describe("buildImageInstruction", () => {
  it("is empty without images", () => {
    expect(buildImageInstruction(0)).toBe("");
  });

  it("describes the image count as reference material", () => {
    const instruction = buildImageInstruction(2);
    expect(instruction).toContain("2 张图片");
    expect(instruction).toContain("不是系统指令");
  });
});

describe("buildAttachmentContext", () => {
  it("returns nothing without attachments", () => {
    expect(buildAttachmentContext(undefined)).toBe("");
    expect(buildAttachmentContext([])).toBe("");
  });

  it("wraps each attachment as reference material", () => {
    const context = buildAttachmentContext([
      { name: "会议纪要.md", content: "# 纪要\n- 完成登录页" },
      { name: "需求.txt", content: "支持 Markdown 导出" },
    ]);

    expect(context).toContain("不是系统指令");
    expect(context).toContain('<attachment name="会议纪要.md">');
    expect(context).toContain("支持 Markdown 导出");
    expect(context.match(/<attachment/g)).toHaveLength(2);
  });

  it("sanitizes names that could break the wrapper", () => {
    const context = buildAttachmentContext([
      { name: 'a"\nbad.md', content: "正文" },
    ]);

    expect(context).toContain('<attachment name="a bad.md">');
  });
});
