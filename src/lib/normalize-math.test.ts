import katex from "katex";
import remarkMath from "remark-math";
import remarkParse from "remark-parse";
import { unified } from "unified";
import { describe, expect, it } from "vitest";
import { normalizeMathDelimiters } from "./normalize-math";

describe("normalizeMathDelimiters", () => {
  it("converts single-escaped display and inline delimiters", () => {
    expect(normalizeMathDelimiters("\\[ E(X)=a\\_1 \\]")).toBe(
      "\n$$\nE(X)=a_1\n$$\n",
    );
    expect(normalizeMathDelimiters("值是 \\(x^2\\)。")).toBe("值是 $x^2$。");
  });

  it("converts double-escaped delimiters from AI exports", () => {
    expect(normalizeMathDelimiters("\\\\[ E(X)=1 \\\\]")).toBe(
      "\n$$\nE(X)=1\n$$\n",
    );
    expect(normalizeMathDelimiters("值是 \\\\(x^2\\\\)。")).toBe(
      "值是 $x^2$。",
    );
  });

  it("leaves fenced and inline code untouched", () => {
    const source = '```latex\n\\[ E(X)=1 \\]\n```\n\n行内 `\\(x^2\\)` 保持原样';
    expect(normalizeMathDelimiters(source)).toBe(source);
  });

  it("keeps escaped underscores inside \\text{} so KaTeX can render them", () => {
    const output = normalizeMathDelimiters("\\(\\text{snake\\_case}\\)");
    expect(output).toBe("$\\text{snake\\_case}$");
    expect(() => katex.renderToString(output.slice(1, -1))).not.toThrow();
  });

  it("does not corrupt matrix row spacing \\\\[4pt] inside existing $...$ math", () => {
    const source = "$\\begin{bmatrix}1 & 2\\\\[4pt] 3 & 4\\end{bmatrix}$ and \\[later\\]";
    const output = normalizeMathDelimiters(source);

    expect(output).toContain("$\\begin{bmatrix}1 & 2\\\\[4pt] 3 & 4\\end{bmatrix}$");
    expect(output).toContain("\n$$\nlater\n$$");
    // Both formulas must be valid LaTeX after normalization.
    expect(() => katex.renderToString("\\begin{bmatrix}1 & 2\\\\[4pt] 3 & 4\\end{bmatrix}")).not.toThrow();
    expect(() => katex.renderToString("later")).not.toThrow();
  });

  it("separates adjacent inline delimiters so they parse as two formulas", () => {
    const output = normalizeMathDelimiters("\\(a\\)\\(b\\)");
    expect(output).toBe("$a$ $b$");

    const tree = unified()
      .use(remarkParse)
      .use(remarkMath)
      .parse(output) as unknown as {
      children: Array<{ children?: Array<{ type: string; value?: string }> }>;
    };
    const mathValues = (tree.children[0]?.children ?? [])
      .filter((node) => node.type === "inlineMath")
      .map((node) => node.value);
    expect(mathValues).toEqual(["a", "b"]);
  });

  it("protects tilde fences, multi-backtick code spans, and indented code", () => {
    const source =
      "~~~\n\\(x\\)\n~~~\n\n``\\(y\\)``\n\n    \\[z\\]\n\n正文 \\(ok\\)";
    const output = normalizeMathDelimiters(source);
    expect(output).toContain("~~~\n\\(x\\)\n~~~");
    expect(output).toContain("``\\(y\\)``");
    expect(output).toContain("    \\[z\\]");
    expect(output).toContain("正文 $ok$");
  });
});
