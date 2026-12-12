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

function markdownDocument(note: Pick<Note, "title" | "content">) {
  const title = note.title.trim();
  if (!title) return note.content;
  if (/^\s*#\s/.test(note.content)) return note.content;
  return `# ${title}\n\n${note.content}`;
}

export function exportNoteAsMarkdown(
  note: Pick<Note, "title" | "content">,
) {
  const blob = new Blob([markdownDocument(note)], {
    type: "text/markdown;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${noteExportFileName(note.title)}.md`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}
