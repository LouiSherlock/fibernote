import { docxBufferToMarkdown } from "@/lib/docx-to-markdown";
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
    text = await docxBufferToMarkdown(buffer);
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
