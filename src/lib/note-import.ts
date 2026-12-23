import {
  detectAttachmentKind,
  stripBom,
} from "@/lib/ai/attachment-utils";
import { docxBufferToMarkdown } from "@/lib/docx-to-markdown";

export const MAX_NOTE_IMPORT_BYTES = 10 * 1024 * 1024;
export const MAX_NOTE_CONTENT_CHARS = 1_000_000;

export class NoteImportError extends Error {
  constructor(
    readonly code: "unsupported" | "too_large" | "too_long",
  ) {
    super(code);
  }
}

export interface ImportedNoteFile {
  title: string;
  content: string;
}

/**
 * Converts an imported Markdown / TXT / Word (.docx) file into the title and
 * Markdown body of a new note. Runs on the server only.
 */
export async function convertImportFileToNote(
  file: File,
): Promise<ImportedNoteFile> {
  const kind = detectAttachmentKind(file.name, file.type);
  if (!kind) throw new NoteImportError("unsupported");
  if (file.size > MAX_NOTE_IMPORT_BYTES) {
    throw new NoteImportError("too_large");
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const content =
    kind === "docx"
      ? await docxBufferToMarkdown(buffer)
      : stripBom(new TextDecoder("utf-8").decode(buffer));
  // Reject oversized bodies explicitly instead of letting a later write fail
  // after creating an empty note shell.
  if (content.length > MAX_NOTE_CONTENT_CHARS) {
    throw new NoteImportError("too_long");
  }
  const title =
    file.name
      .replace(/\.(md|markdown|txt|docx)$/i, "")
      .trim()
      .slice(0, 500) || "无标题笔记";

  return { title, content };
}
