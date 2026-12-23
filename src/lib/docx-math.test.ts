import { describe, expect, it } from "vitest";
import { computeBlockMathSize, computeInlineMathSize } from "@/lib/docx-math";

describe("computeInlineMathSize", () => {
  it("converts 192 DPI pixels to natural 96 DPI dimensions without forcing 20px height", () => {
    // Measured MathJax + sharp outputs at 192 DPI for common expressions.
    const mc2 = computeInlineMathSize(139, 33);
    expect(mc2).toEqual({ width: Math.round(69.5), height: Math.round(16.5) });

    const fraction = computeInlineMathSize(29, 44);
    expect(fraction.height).toBe(22);
    expect(fraction.height).not.toBe(20);
    expect(fraction.width).toBe(15);
  });

  it("caps tall inline formulas at max height while scaling width proportionally", () => {
    // Natural size at 96 DPI: 60x120 -> height capped to 48 => width 24.
    const size = computeInlineMathSize(120, 240);
    expect(size).toEqual({ width: 24, height: 48 });
    expect(size.width / size.height).toBeCloseTo(120 / 240, 2);
  });

  it("scales overly wide inline formulas down proportionally by width", () => {
    // Natural size at 96 DPI: 1200x40 -> width capped to 440 => height ~14.67.
    const size = computeInlineMathSize(2400, 80);
    expect(size.width).toBe(440);
    expect(size.height).toBe(Math.round(40 * (440 / 1200)));
    expect(Math.abs(size.height - 40 * (440 / 1200))).toBeLessThanOrEqual(1);
  });

  it("never returns zero or negative dimensions for degenerate inputs", () => {
    for (const [w, h] of [
      [0, 0],
      [-10, 20],
      [Number.NaN, Number.POSITIVE_INFINITY],
    ]) {
      const size = computeInlineMathSize(w, h);
      expect(size.width).toBeGreaterThanOrEqual(1);
      expect(size.height).toBeGreaterThanOrEqual(1);
      expect(Number.isFinite(size.width)).toBe(true);
      expect(Number.isFinite(size.height)).toBe(true);
    }
  });
});

describe("computeBlockMathSize", () => {
  it("halves 192 DPI pixels into 96 DPI space instead of displaying them 2x too large", () => {
    const size = computeBlockMathSize(139, 35);
    expect(size.width).toBe(70);
    expect(size.height).toBe(18);
    expect(size.width).toBeLessThan(139 / 2 + 1);
  });

  it("shrinks formulas wider than the printable width uniformly", () => {
    // Natural size at 96 DPI: 1200x200 -> capped at 520 width.
    const size = computeBlockMathSize(2400, 400);
    expect(size.width).toBe(520);
    expect(size.height).toBe(Math.round(200 * (520 / 1200)));
    expect(Math.abs(size.height - 200 * (520 / 1200))).toBeLessThanOrEqual(1);
  });

  it("never upscales small block formulas", () => {
    const size = computeBlockMathSize(80, 40);
    expect(size.width).toBeLessThanOrEqual(40);
    expect(size.height).toBeLessThanOrEqual(20);
  });
});
