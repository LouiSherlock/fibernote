import { liteAdaptor } from "mathjax-full/js/adaptors/liteAdaptor.js";
import { RegisterHTMLHandler } from "mathjax-full/js/handlers/html.js";
import { AllPackages } from "mathjax-full/js/input/tex/AllPackages.js";
import { TeX } from "mathjax-full/js/input/tex.js";
import { mathjax } from "mathjax-full/js/mathjax.js";
import { SVG } from "mathjax-full/js/output/svg.js";

const adaptor = liteAdaptor();
RegisterHTMLHandler(adaptor);

const tex = new TeX({ packages: AllPackages });
const svgOutput = new SVG({ fontCache: "local" });
const mathDocument = mathjax.document("", {
  InputJax: tex,
  OutputJax: svgOutput,
});

export interface MathImage {
  buffer: Buffer;
  width: number;
  height: number;
}

const MATH_CACHE_LIMIT = 200;
const mathCache = new Map<string, Promise<MathImage>>();

/**
 * Renders a LaTeX expression to a transparent PNG on the server. MathJax
 * produces a self-contained SVG (local font cache), then sharp rasterizes it
 * at 192 DPI for Word compatibility.
 */
export function renderMathToPng(
  latex: string,
  display = false,
): Promise<MathImage> {
  const key = `${display ? "display" : "inline"}:${latex}`;
  const cached = mathCache.get(key);
  if (cached) return cached;

  const pending = (async () => {
    // Load sharp dynamically so Turbopack keeps this module synchronous; a
    // static ESM import of the native sharp external turns the route's import
    // graph into async modules and breaks the route handler's exports.
    const { default: sharp } = await import("sharp");
    const node = mathDocument.convert(latex, {
      display,
      em: 16,
      ex: 8,
      containerWidth: 1200,
    });
    const svg = adaptor.innerHTML(node);
    const { data, info } = await sharp(Buffer.from(svg), {
      density: 192,
    })
      .png()
      .toBuffer({ resolveWithObject: true });

    return {
      buffer: data,
      width: info.width,
      height: info.height,
    };
  })();

  mathCache.set(key, pending);
  if (mathCache.size > MATH_CACHE_LIMIT) {
    const oldestKey = mathCache.keys().next().value;
    if (oldestKey) mathCache.delete(oldestKey);
  }
  pending.catch(() => {
    if (mathCache.get(key) === pending) mathCache.delete(key);
  });

  return pending;
}
