import mammoth from "mammoth";
import TurndownService from "turndown";
import { gfm } from "turndown-plugin-gfm";

function createTurndown() {
  const service = new TurndownService({
    headingStyle: "atx",
    codeBlockStyle: "fenced",
    bulletListMarker: "-",
    emDelimiter: "*",
  });
  service.use(gfm);
  // Word images are intentionally dropped: no base64 payloads and no
  // placeholders, only the surrounding text survives.
  service.addRule("image", {
    filter: "img",
    replacement: () => "",
  });
  return service;
}

/**
 * Converts a .docx buffer to GFM Markdown. Runs on the server so the browser
 * bundle stays small.
 */
export async function docxBufferToMarkdown(buffer: Buffer) {
  const html = await mammoth.convertToHtml(
    { buffer },
    {
      // Never read image bytes: the converter emits empty src attributes and
      // the turndown rule above removes the tag altogether.
      convertImage: mammoth.images.imgElement(async () => ({ src: "" })),
    },
  );
  return createTurndown().turndown(html.value);
}
