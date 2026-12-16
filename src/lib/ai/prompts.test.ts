import { describe, expect, it } from "vitest";
import {
  buildAttachedNotesContext,
  buildAttachmentContext,
  buildImageInstruction,
  buildToolAvailabilityInstruction,
} from "@/lib/ai/prompts";

const noteId = "11111111-1111-4111-8111-111111111111";
const otherNoteId = "22222222-2222-4222-8222-222222222222";

describe("buildAttachedNotesContext", () => {
  it("returns nothing when no notes are attached", () => {
    expect(buildAttachedNotesContext(undefined)).toBe("");
    expect(buildAttachedNotesContext([])).toBe("");
  });

  it("lists attached note IDs and requires read_note for contents", () => {
    const context = buildAttachedNotesContext([noteId, otherNoteId]);

    expect(context).toContain("仅提供笔记 ID");
    expect(context).toContain(`- ${noteId}`);
    expect(context).toContain(`- ${otherNoteId}`);
    expect(context).toContain("read_note");
    expect(context).toContain("不要编造未读取的内容");
  });
});

describe("buildToolAvailabilityInstruction", () => {
  it("warns when no attached note can be edited", () => {
    const instruction = buildToolAvailabilityInstruction(false);

    expect(instruction).toContain("append_to_current_note");
    expect(instruction).toContain("replace_current_note");
  });

  it("returns nothing when an attached note is editable", () => {
    expect(buildToolAvailabilityInstruction(true)).toBe("");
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
