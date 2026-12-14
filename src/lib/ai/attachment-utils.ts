/** Shared, dependency-free limits and checks for AI chat attachments. */

export type AttachmentKind = "markdown" | "text" | "docx";

export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
export const MAX_ATTACHMENT_CHARS = 30_000;
export const MAX_ATTACHMENTS = 4;

const DOCX_MIME =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

function extensionOf(fileName: string) {
  const name = fileName.trim().toLowerCase();
  const dot = name.lastIndexOf(".");
  return dot >= 0 ? name.slice(dot) : "";
}

/**
 * Markdown / plain text / Word (.docx) only. Legacy `.doc` needs a manual
 * conversion to `.docx` before it can be parsed.
 */
export function detectAttachmentKind(
  fileName: string,
  mimeType: string,
): AttachmentKind | null {
  const extension = extensionOf(fileName);
  const mime = mimeType.trim().toLowerCase();

  if (extension === ".docx" || mime === DOCX_MIME) return "docx";
  if (extension === ".md" || extension === ".markdown" || mime === "text/markdown") {
    return "markdown";
  }
  if (extension === ".txt" || mime === "text/plain") return "text";
  return null;
}

export function stripBom(text: string) {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

/** Normalizes text and caps it at the context budget. */
export function truncateAttachment(content: string) {
  const normalized = stripBom(content).trim();
  if (normalized.length <= MAX_ATTACHMENT_CHARS) {
    return { markdown: normalized, truncated: false };
  }
  return {
    markdown: `${normalized.slice(0, MAX_ATTACHMENT_CHARS)}\n\n（附件较长，以上为前 ${MAX_ATTACHMENT_CHARS} 个字符。）`,
    truncated: true,
  };
}
