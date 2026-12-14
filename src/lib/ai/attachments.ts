import mammoth from "mammoth";
import TurndownService from "turndown";
import { gfm } from "turndown-plugin-gfm";
import {
  detectAttachmentKind,
  truncateAttachment,
  type AttachmentKind,
} from "@/lib/ai/attachment-utils";

export class AttachmentError extends Error {
  constructor(readonly code: "unsupported" | "empty") {
    super(code);
  }
}

export interface AttachmentConversion {
  name: string;
  markdown: string;
  chars: number;
  truncated: boolean;
  kind: AttachmentKind;
}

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
 * .md/.txt are read as UTF-8; .docx goes through mammoth (HTML) and turndown
 * (GFM Markdown). Runs on the server so the browser bundle stays small.
 */
export async function convertAttachmentToMarkdown(
  file: File,
): Promise<AttachmentConversion> {
  const kind = detectAttachmentKind(file.name, file.type);
  if (!kind) throw new AttachmentError("unsupported");

  const buffer = Buffer.from(await file.arrayBuffer());

  let text: string;
  if (kind === "docx") {
    const html = await mammoth.convertToHtml(
      { buffer },
      {
        // Never read image bytes: the converter emits empty src attributes and
        // the turndown rule above removes the tag altogether.
        convertImage: mammoth.images.imgElement(async () => ({ src: "" })),
      },
    );
    text = createTurndown().turndown(html.value);
  } else {
    text = new TextDecoder("utf-8").decode(buffer);
  }

  const { markdown, truncated } = truncateAttachment(text);
  if (!markdown) throw new AttachmentError("empty");

  return {
    name: file.name,
    markdown,
    chars: markdown.length,
    truncated,
    kind,
  };
}
