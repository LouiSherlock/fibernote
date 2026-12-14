import { describe, expect, it } from "vitest";
import {
  MAX_ATTACHMENT_CHARS,
  detectAttachmentKind,
  stripBom,
  truncateAttachment,
} from "@/lib/ai/attachment-utils";

describe("detectAttachmentKind", () => {
  it("recognizes markdown, text and docx", () => {
    expect(detectAttachmentKind("笔记.md", "")).toBe("markdown");
    expect(detectAttachmentKind("笔记.markdown", "")).toBe("markdown");
    expect(detectAttachmentKind("笔记.TXT", "text/plain")).toBe("text");
    expect(
      detectAttachmentKind("需求.docx", "application/octet-stream"),
    ).toBe("docx");
    expect(
      detectAttachmentKind(
        "需求",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      ),
    ).toBe("docx");
  });

  it("rejects legacy doc and other formats", () => {
    expect(detectAttachmentKind("旧文档.doc", "application/msword")).toBeNull();
    expect(detectAttachmentKind("图片.png", "image/png")).toBeNull();
  });
});

describe("truncateAttachment", () => {
  it("strips the BOM and trims whitespace", () => {
    expect(stripBom("\uFEFF正文")).toBe("正文");
    expect(truncateAttachment("  \uFEFF正文 \n")).toEqual({
      markdown: "正文",
      truncated: false,
    });
  });

  it("caps long content and marks it", () => {
    const { markdown, truncated } = truncateAttachment(
      "a".repeat(MAX_ATTACHMENT_CHARS + 50),
    );

    expect(truncated).toBe(true);
    expect(markdown).toContain("以上为前");
    expect(markdown.startsWith("a".repeat(MAX_ATTACHMENT_CHARS))).toBe(true);
  });
});
