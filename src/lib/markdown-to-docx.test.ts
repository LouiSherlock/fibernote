import { describe, expect, it } from "vitest";
import { markdownToDocx } from "@/lib/markdown-to-docx";

describe("markdownToDocx", () => {
  it("renders common Markdown structures into a docx archive", async () => {
    const markdown = [
      "# 标题",
      "",
      "普通段落，包含 **粗体**、*斜体*、~~删除线~~、`行内代码` 和 [链接](https://example.com)。",
      "",
      "> 引用块",
      "",
      "- 无序项",
      "  - 嵌套项",
      "- [x] 已完成任务",
      "",
      "1. 第一项",
      "2. 第二项",
      "",
      "```ts",
      "const value = 1;",
      "```",
      "",
      "| 列一 | 列二 |",
      "| --- | ---: |",
      "| 内容 | 123 |",
      "",
      "---",
      "",
      "![跳过图片](https://example.com/image.png)",
      "",
      "硬换行  ",
      "下一行",
    ].join("\n");

    const buffer = await markdownToDocx(markdown);

    expect(buffer.subarray(0, 2).toString("utf8")).toBe("PK");
    expect(buffer.length).toBeGreaterThan(1000);
  });

  it("creates a valid document for empty Markdown", async () => {
    const buffer = await markdownToDocx("");
    expect(buffer.subarray(0, 2).toString("utf8")).toBe("PK");
  });

  it("embeds inline and block math as PNG images", async () => {
    const markdown = [
      "# 公式测试",
      "",
      "行内公式：$E = mc^2$。",
      "",
      "$$",
      "\\int_a^b f(x)\\,dx = F(b)-F(a)",
      "$$",
      "",
      "| 名称 | 公式 |",
      "| --- | --- |",
      "| 圆面积 | $S=\\pi r^2$ |",
    ].join("\n");

    const buffer = await markdownToDocx(markdown);
    const archive = buffer.toString("latin1");

    expect(buffer.subarray(0, 2).toString("utf8")).toBe("PK");
    expect(archive).toContain("word/media/");
  });
});
