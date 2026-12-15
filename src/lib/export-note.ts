import { apiBlobRequest } from "@/lib/api-client";
import type { Note } from "@/lib/workspace-types";

export function noteExportFileName(title: string) {
  const value = title
    .trim()
    .replace(/[\\/:*?"<>|]/g, " ")
    .replace(/\s+/g, " ")
    .slice(0, 80)
    .trim();
  return value || "无标题笔记";
}

export function noteMarkdownDocument(note: Pick<Note, "title" | "content">) {
  const title = note.title.trim();
  if (!title) return note.content;
  if (/^\s*#\s/.test(note.content)) return note.content;
  return `# ${title}\n\n${note.content}`;
}

function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

export function exportNoteAsMarkdown(
  note: Pick<Note, "title" | "content">,
) {
  const blob = new Blob([noteMarkdownDocument(note)], {
    type: "text/markdown;charset=utf-8",
  });
  downloadBlob(blob, `${noteExportFileName(note.title)}.md`);
}

export async function exportNoteAsDocx(
  note: Pick<Note, "title" | "content">,
) {
  const blob = await apiBlobRequest("/api/notes/export/docx", {
    method: "POST",
    body: { title: note.title, content: note.content },
  });
  downloadBlob(blob, `${noteExportFileName(note.title)}.docx`);
}
