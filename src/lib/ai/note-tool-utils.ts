import type { Folder } from "@/lib/workspace-types";
import { AI_ASSISTANT_SHORT_NAME } from "@/lib/ai/assistant-name";

export function appendNoteContent(base: string, addition: string) {
  const left = base.trimEnd();
  const right = addition.trim();
  if (!right) return base;
  return left ? `${left}\n\n${right}` : right;
}

/** First level-1 heading in Markdown content, if any. */
export function extractHeadingTitle(content: string) {
  return content.match(/^#\s+(.+?)\s*$/m)?.[1]?.trim() ?? null;
}

/** Explicit title → first level-1 heading → timestamped fallback. */
export function deriveNoteTitle(
  content: string,
  title: string | undefined,
  now = new Date(),
) {
  const explicit = title?.trim();
  if (explicit) return explicit.slice(0, 500);

  const heading = extractHeadingTitle(content);
  if (heading) return heading.slice(0, 500);

  const stamp = new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(now);
  return `${AI_ASSISTANT_SHORT_NAME}笔记 · ${stamp}`.slice(0, 500);
}

/** Resolve a folder name case-insensitively, then fall back to the given folder. */
export function resolveFolder(
  folders: Folder[],
  name: string | undefined,
  fallbackId?: string | null,
) {
  const requested = name?.trim().toLowerCase();
  const matched = requested
    ? folders.find((folder) => folder.name.trim().toLowerCase() === requested)
    : undefined;
  if (matched) return matched;

  return (
    folders.find((folder) => folder.id === fallbackId) ??
    folders.find((folder) => folder.isDefault) ??
    folders[0]
  );
}

/**
 * Folder for an AI-created note. The request's active folder wins unless the
 * user actually named a folder in their message; the model's `folder` argument
 * alone is not trusted, because models tend to fill in the default folder by
 * habit.
 */
export function resolveCreateFolder(
  folders: Folder[],
  requestedName: string | undefined,
  activeFolderId: string | null | undefined,
  noteFolderId?: string | null,
  userText?: string,
) {
  const requested = requestedName?.trim().toLowerCase();
  const matched = requested
    ? folders.find((folder) => folder.name.trim().toLowerCase() === requested)
    : undefined;

  const normalizedText = userText?.trim().toLowerCase() ?? "";
  const userNamedFolder =
    matched != null &&
    normalizedText.length > 0 &&
    normalizedText.includes(matched.name.trim().toLowerCase());

  if (matched && userNamedFolder) return matched;
  return resolveFolder(folders, undefined, activeFolderId ?? noteFolderId);
}
