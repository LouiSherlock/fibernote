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
});
