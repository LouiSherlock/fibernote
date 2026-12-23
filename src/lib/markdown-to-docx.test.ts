import { unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { markdownToDocx, safeDocxLink } from "@/lib/markdown-to-docx";

function readZipText(buffer: Buffer, entryPath: string): string {
  const entries = unzipSync(new Uint8Array(buffer));
  const data = entries[entryPath];
  if (!data) throw new Error(`Missing zip entry: ${entryPath}`);
  return new TextDecoder("utf-8").decode(data);
}

interface NumberedParagraph {
  text: string;
  ilvl: number;
  numId: number;
}

function getNumberedParagraphs(documentXml: string): NumberedParagraph[] {
  const result: NumberedParagraph[] = [];
  for (const p of documentXml.match(/<w:p\b[^>]*>[\s\S]*?<\/w:p>/g) ?? []) {
    const ilvlMatch = p.match(/<w:ilvl w:val="(\d+)"\s*\/>/);
    const numIdMatch = p.match(/<w:numId w:val="(\d+)"\s*\/>/);
    if (!ilvlMatch || !numIdMatch) continue;
    const text = [...p.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)]
      .map((match) => match[1])
      .join("");
    result.push({
      text,
      ilvl: Number(ilvlMatch[1]),
      numId: Number(numIdMatch[1]),
    });
  }
  return result;
}

interface ConcreteNum {
  numId: number;
  abstractNumId: number;
  startOverrides: Record<number, number>;
}

function getConcreteNums(numberingXml: string): Map<number, ConcreteNum> {
  const map = new Map<number, ConcreteNum>();
  for (const match of numberingXml.matchAll(
    /<w:num w:numId="(\d+)">([\s\S]*?)<\/w:num>/g,
  )) {
    const numId = Number(match[1]);
    const body = match[2];
    const absMatch = body.match(/<w:abstractNumId w:val="(\d+)"\s*\/>/);
    if (!absMatch) throw new Error(`Missing abstractNumId for numId ${numId}`);
    const startOverrides: Record<number, number> = {};
    for (const lvl of body.matchAll(
      /<w:lvlOverride w:ilvl="(\d+)">([\s\S]*?)<\/w:lvlOverride>/g,
    )) {
      const startMatch = lvl[2].match(/<w:startOverride w:val="(\d+)"\s*\/>/);
      if (startMatch) startOverrides[Number(lvl[1])] = Number(startMatch[1]);
    }
    map.set(numId, {
      numId,
      abstractNumId: Number(absMatch[1]),
      startOverrides,
    });
  }
  return map;
}

describe("safeDocxLink", () => {
  it("accepts http, https and well-formed mailto URLs", () => {
    expect(safeDocxLink("https://example.com/a?x=1")).toBe(
      "https://example.com/a?x=1",
    );
    expect(safeDocxLink("http://localhost:3000/path")).toBe(
      "http://localhost:3000/path",
    );
    expect(safeDocxLink("mailto:alice@example.com")).toBe(
      "mailto:alice@example.com",
    );
    expect(safeDocxLink("mailto:bob@example.com?subject=Hello")).toBe(
      "mailto:bob@example.com?subject=Hello",
    );
  });

  it("rejects unsafe protocols, empty values and malformed mail addresses", () => {
    const rejected = [
      "javascript:alert(1)",
      "JaVaScRiPt:alert(1)",
      "java\tscript:alert(1)",
      "  javascript:alert(1)  ",
      "file:///C:/calc.exe",
      "FILE://server/share",
      "vbscript:msgbox(1)",
      "data:text/html,<script>alert(1)</script>",
      "",
      "   ",
      "/relative/path",
      "#anchor",
      "http://",
      "mailto:",
      "mailto:not-an-address",
      "mailto:a b@example.com",
      "mailto://host/path",
    ];
    for (const url of rejected) {
      expect(safeDocxLink(url)).toBeNull();
    }
  });
});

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

  it("only writes sanitized http/https/mailto external hyperlink relationships", async () => {
    const markdown = [
      "[ok](https://example.com/path?a=1&b=2)",
      "[http](http://example.com)",
      "[mail](mailto:alice@example.com)",
      "[js](javascript:alert(1))",
      "[file](file:///C:/calc.exe)",
      "[empty]()",
      "[vb](vbscript:msgbox(1))",
      "[rel](/notes/123)",
      "**[boldBad](javascript:alert(2))**",
    ].join(" ");

    const buffer = await markdownToDocx(markdown);
    const rels = readZipText(buffer, "word/_rels/document.xml.rels");
    const documentXml = readZipText(buffer, "word/document.xml");

    expect(rels).not.toContain("javascript:");
    expect(rels).not.toContain("file:");
    expect(rels).not.toContain("vbscript:");
    expect(rels).not.toContain('Target=""');
    expect(rels).toContain('Target="https://example.com/path?a=1&amp;b=2"');
    expect(rels).toContain('Target="http://example.com/"');
    expect(rels).toContain('Target="mailto:alice@example.com"');
    expect(documentXml.match(/<w:hyperlink\b/g)).toHaveLength(3);
    expect(documentXml).toContain(">boldBad</w:t>");
  });

  it("gives each ordered list its own instance and start number", async () => {
    const markdown = [
      "5. Top five",
      "",
      "   3. Alpha three",
      "   4. Alpha four",
      "6. Top six",
      "   1. Beta one",
      "      1. Beta deep one",
      "      2. Beta deep two",
      "   2. Beta two",
      "7. Top seven",
      "",
      "Break paragraph.",
      "",
      "1. Second list one",
      "2. Second list two",
    ].join("\n");

    const buffer = await markdownToDocx(markdown);
    const documentXml = readZipText(buffer, "word/document.xml");
    const numberingXml = readZipText(buffer, "word/numbering.xml");

    expect(documentXml).not.toMatch(/<w:numId w:val="\{/);

    const items = getNumberedParagraphs(documentXml);
    expect(items.map((item) => item.text)).toEqual([
      "Top five",
      "Alpha three",
      "Alpha four",
      "Top six",
      "Beta one",
      "Beta deep one",
      "Beta deep two",
      "Beta two",
      "Top seven",
      "Second list one",
      "Second list two",
    ]);

    const [
      topFive,
      alphaThree,
      alphaFour,
      topSix,
      betaOne,
      betaDeepOne,
      betaDeepTwo,
      betaTwo,
      topSeven,
      secondOne,
      secondTwo,
    ] = items;

    // Indentation levels follow nesting depth.
    expect(topFive.ilvl).toBe(0);
    expect(topSix.ilvl).toBe(0);
    expect(topSeven.ilvl).toBe(0);
    expect(alphaThree.ilvl).toBe(1);
    expect(alphaFour.ilvl).toBe(1);
    expect(betaOne.ilvl).toBe(1);
    expect(betaTwo.ilvl).toBe(1);
    expect(betaDeepOne.ilvl).toBe(2);
    expect(betaDeepTwo.ilvl).toBe(2);
    expect(secondOne.ilvl).toBe(0);
    expect(secondTwo.ilvl).toBe(0);

    // One instance within a list, distinct instances across independent lists.
    expect(topFive.numId).toBe(topSix.numId);
    expect(topSix.numId).toBe(topSeven.numId);
    expect(alphaThree.numId).toBe(alphaFour.numId);
    expect(betaOne.numId).toBe(betaTwo.numId);
    expect(betaDeepOne.numId).toBe(betaDeepTwo.numId);
    expect(secondOne.numId).toBe(secondTwo.numId);

    expect(alphaThree.numId).not.toBe(topFive.numId);
    expect(betaOne.numId).not.toBe(topFive.numId);
    expect(alphaThree.numId).not.toBe(betaOne.numId);
    expect(betaDeepOne.numId).not.toBe(betaOne.numId);
    expect(secondOne.numId).not.toBe(topFive.numId);

    const nums = getConcreteNums(numberingXml);
    const topNum = nums.get(topFive.numId);
    const alphaNum = nums.get(alphaThree.numId);
    const betaNum = nums.get(betaOne.numId);
    const deepNum = nums.get(betaDeepOne.numId);
    const secondTopNum = nums.get(secondOne.numId);

    expect(topNum?.startOverrides[0]).toBe(5);
    expect(alphaNum?.startOverrides[1]).toBe(3);
    expect(betaNum?.startOverrides[1]).toBe(1);
    expect(deepNum?.startOverrides[2]).toBe(1);
    expect(secondTopNum?.startOverrides[0]).toBe(1);
  });

  it("keeps separate lists with the same non-1 start on independent numIds", async () => {
    const markdown = [
      "4. First alpha",
      "4. First beta",
      "",
      "> 7. Quoted item",
      "",
      "4. Second alpha",
      "4. Second beta",
    ].join("\n");

    const buffer = await markdownToDocx(markdown);
    const documentXml = readZipText(buffer, "word/document.xml");
    const numberingXml = readZipText(buffer, "word/numbering.xml");

    const items = getNumberedParagraphs(documentXml);
    expect(items.map((item) => item.text)).toEqual([
      "First alpha",
      "First beta",
      "Quoted item",
      "Second alpha",
      "Second beta",
    ]);
    expect(new Set(items.map((item) => item.numId)).size).toBe(3);
    const nums = getConcreteNums(numberingXml);
    for (const item of items) {
      expect(nums.get(item.numId)?.startOverrides[0]).toBe(
        item.text === "Quoted item" ? 7 : 4,
      );
    }
  });

  it("scales embedded math images from 192 DPI to Word 96 DPI pixels", async () => {
    const buffer = await markdownToDocx("$E = mc^2$\n\n$$E = mc^2$$");
    const documentXml = readZipText(buffer, "word/document.xml");
    const extents = [...documentXml.matchAll(/<wp:extent cx="(\d+)" cy="(\d+)"\s*\/>/g)];
    expect(extents.length).toBe(2);
    for (const [, cx, cy] of extents) {
      // Old code placed 139x35 px directly (~1.32M x 0.33M EMU) instead of ~70x18 px.
      expect(Number(cx)).toBeLessThan(700_000);
      expect(Number(cy)).toBeLessThan(200_000);
    }
  });
});
