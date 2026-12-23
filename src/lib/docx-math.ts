import { AlignmentType, ImageRun, Paragraph } from "docx";
import { renderMathToPng } from "@/lib/math-renderer";

// math-renderer.ts rasterizes MathJax SVG (em = 16 CSS px, ex = 8 CSS px) at
// 192 DPI, so 1 PNG pixel maps to 96 / 192 = 0.5 px in Word's 96 DPI space.
const RENDER_DPI = 192;
const WORD_DPI = 96;
const PNG_TO_WORD_SCALE = WORD_DPI / RENDER_DPI;

const INLINE_MATH_MAX_HEIGHT = 48;
const INLINE_MATH_MAX_WIDTH = 440;
const BLOCK_MATH_MAX_WIDTH = 520;

export interface MathImageSize {
  width: number;
  height: number;
}

function scaleProportionally(
  naturalWidth: number,
  naturalHeight: number,
  maxWidth: number,
  maxHeight: number,
): MathImageSize {
  const widthPx =
    Number.isFinite(naturalWidth) && naturalWidth > 0 ? naturalWidth : 1;
  const heightPx =
    Number.isFinite(naturalHeight) && naturalHeight > 0 ? naturalHeight : 1;
  const scale = Math.min(1, maxWidth / widthPx, maxHeight / heightPx);
  return {
    width: Math.max(1, Math.round(widthPx * scale)),
    height: Math.max(1, Math.round(heightPx * scale)),
  };
}

/**
 * Inline formulas keep their natural height converted from 192 DPI to 96 DPI so
 * fractions and sums are never squashed to a fixed height. Size caps scale width
 * and height together to preserve the aspect ratio.
 */
export function computeInlineMathSize(
  imageWidth: number,
  imageHeight: number,
): MathImageSize {
  return scaleProportionally(
    imageWidth * PNG_TO_WORD_SCALE,
    imageHeight * PNG_TO_WORD_SCALE,
    INLINE_MATH_MAX_WIDTH,
    INLINE_MATH_MAX_HEIGHT,
  );
}

/**
 * Block formulas use their natural 96 DPI size and only shrink uniformly when
 * wider than the printable column width.
 */
export function computeBlockMathSize(
  imageWidth: number,
  imageHeight: number,
): MathImageSize {
  return scaleProportionally(
    imageWidth * PNG_TO_WORD_SCALE,
    imageHeight * PNG_TO_WORD_SCALE,
    BLOCK_MATH_MAX_WIDTH,
    Number.POSITIVE_INFINITY,
  );
}

export async function createInlineMathRun(latex: string) {
  const image = await renderMathToPng(latex, false);
  const { width, height } = computeInlineMathSize(image.width, image.height);

  return new ImageRun({
    type: "png",
    data: image.buffer,
    transformation: { width, height },
    altText: {
      title: "数学公式",
      description: latex,
      name: "math-inline",
    },
  });
}

export async function createBlockMathParagraph(latex: string) {
  const image = await renderMathToPng(latex, true);
  const { width, height } = computeBlockMathSize(image.width, image.height);

  return new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { before: 160, after: 160 },
    children: [
      new ImageRun({
        type: "png",
        data: image.buffer,
        transformation: { width, height },
        altText: {
          title: "数学公式",
          description: latex,
          name: "math-block",
        },
      }),
    ],
  });
}
