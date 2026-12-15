import { AlignmentType, ImageRun, Paragraph } from "docx";
import { renderMathToPng } from "@/lib/math-renderer";

const INLINE_MATH_HEIGHT = 20;
const INLINE_MATH_MAX_WIDTH = 440;
const BLOCK_MATH_MAX_WIDTH = 520;

export async function createInlineMathRun(latex: string) {
  const image = await renderMathToPng(latex, false);
  const aspect = image.width / Math.max(image.height, 1);
  let height = INLINE_MATH_HEIGHT;
  let width = Math.max(10, Math.round(height * aspect));
  if (width > INLINE_MATH_MAX_WIDTH) {
    const scale = INLINE_MATH_MAX_WIDTH / width;
    width = INLINE_MATH_MAX_WIDTH;
    height = Math.max(1, Math.round(height * scale));
  }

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
  const scale = Math.min(1, BLOCK_MATH_MAX_WIDTH / image.width);
  const width = Math.round(image.width * scale);
  const height = Math.round(image.height * scale);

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
