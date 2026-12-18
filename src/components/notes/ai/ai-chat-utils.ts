import { isTextUIPart } from "ai";
import { MAX_ATTACHMENTS } from "@/lib/ai/attachment-utils";
import {
  isNoteToolName,
  noteToolPresentation,
  type FibernoteUIMessage,
} from "@/lib/ai/note-tools";
import type {
  AiAttachment,
  AiAttachmentResponse,
  AiConversationSummary,
  AiImageUploadResponse,
  AiMode,
} from "@/lib/ai/types";

export const MODEL_STORAGE_KEY = "fibernote.ai.model";
export const MODE_STORAGE_KEY = "fibernote.ai.mode";

export const MODE_OPTIONS: { value: AiMode; label: string }[] = [
  { value: "ask", label: "询问" },
  { value: "edit", label: "编辑" },
];

export const TOOL_CALL_TIMEOUT_MS = 60_000;
export const TOOL_SLOW_HINT_MS = 10_000;

export function mergeConversationSummaries(
  local: AiConversationSummary[],
  remote: AiConversationSummary[],
) {
  const byId = new Map(remote.map((item) => [item.id, item]));
  for (const item of local) {
    const existing = byId.get(item.id);
    if (!existing || item.updatedAt >= existing.updatedAt) {
      byId.set(item.id, item);
    }
  }
  return Array.from(byId.values()).sort((a, b) => {
    const updatedDiff = b.updatedAt.localeCompare(a.updatedAt);
    return updatedDiff !== 0
      ? updatedDiff
      : b.createdAt.localeCompare(a.createdAt);
  });
}

export interface ToolPartLike {
  type: string;
  state?: string;
  input?: unknown;
  output?: unknown;
  errorText?: string;
  toolName?: string;
  toolCallId?: string;
}

export interface ToolTiming {
  start: number;
  end?: number;
}

export interface ToolStatusRow {
  key: string;
  name: string;
  label: string;
  noteId?: string;
  folderId?: string;
  isError?: boolean;
  isPending?: boolean;
  durationMs?: number;
}

export function readStoredModel() {
  if (typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(MODEL_STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
}

export function readStoredMode(): AiMode {
  if (typeof window === "undefined") return "edit";
  try {
    return window.localStorage.getItem(MODE_STORAGE_KEY) === "ask"
      ? "ask"
      : "edit";
  } catch {
    return "edit";
  }
}

export async function uploadAttachmentFile(
  file: File,
): Promise<AiAttachmentResponse> {
  const body = new FormData();
  body.append("file", file);
  const response = await fetch("/api/ai/attachments", { method: "POST", body });
  if (response.status === 401) {
    window.dispatchEvent(new Event("cloud-notes:unauthorized"));
  }
  if (!response.ok) {
    const data = (await response.json().catch(() => null)) as {
      error?: string;
    } | null;
    throw new Error(data?.error ?? "附件解析失败，请重试。");
  }
  return (await response.json()) as AiAttachmentResponse;
}

export async function uploadImageFile(
  file: File,
): Promise<AiImageUploadResponse> {
  const body = new FormData();
  body.append("file", file);
  const response = await fetch("/api/ai/images", { method: "POST", body });
  if (response.status === 401) {
    window.dispatchEvent(new Event("cloud-notes:unauthorized"));
  }
  if (!response.ok) {
    const data = (await response.json().catch(() => null)) as {
      error?: string;
    } | null;
    throw new Error(data?.error ?? "图片上传失败，请重试。");
  }
  return (await response.json()) as AiImageUploadResponse;
}

export function mergeAttachments(
  base: AiAttachment[],
  extra: AiAttachment[],
) {
  const seen = new Set<string>();
  const merged: AiAttachment[] = [];
  for (const attachment of [...base, ...extra]) {
    if (seen.has(attachment.id)) continue;
    seen.add(attachment.id);
    merged.push(attachment);
  }
  // The request schema accepts at most MAX_ATTACHMENTS; older files fall out
  // of the context window first.
  return merged.slice(-MAX_ATTACHMENTS);
}

export function omitKey<T>(record: Record<string, T>, key: string) {
  const next = { ...record };
  delete next[key];
  return next;
}

export function shortTitle(title: string | null | undefined) {
  const value = title?.trim() || "无标题笔记";
  return value.length > 28 ? `${value.slice(0, 28)}…` : value;
}

export function messageText(message: FibernoteUIMessage) {
  return message.parts
    .filter(isTextUIPart)
    .map((part) => part.text)
    .join("");
}

export function toolNameOf(part: ToolPartLike) {
  if (part.type === "dynamic-tool") return part.toolName ?? "";
  if (part.type.startsWith("tool-")) return part.type.slice("tool-".length);
  return "";
}

export function formatToolDuration(durationMs: number) {
  return durationMs < 1000
    ? `${Math.max(1, Math.round(durationMs))}ms`
    : `${(durationMs / 1000).toFixed(1)}s`;
}

export function deletedNoteIdsInMessages(messages: FibernoteUIMessage[]) {
  const ids = new Set<string>();
  for (const message of messages) {
    for (const raw of message.parts) {
      const part = raw as unknown as ToolPartLike;
      if (toolNameOf(part) !== "delete_note") continue;
      if (part.state !== "output-available") continue;
      const output =
        part.output && typeof part.output === "object"
          ? (part.output as Record<string, unknown>)
          : null;
      if (typeof output?.noteId === "string") ids.add(output.noteId);
    }
  }
  return ids;
}

export function toolStatuses(
  message: FibernoteUIMessage,
  timings: Map<string, ToolTiming>,
  now: number,
  deletedNoteIds?: ReadonlySet<string>,
): ToolStatusRow[] {
  const rows: ToolStatusRow[] = [];

  message.parts.forEach((raw, index) => {
    const part = raw as unknown as ToolPartLike;
    const name = toolNameOf(part);
    if (!name) return;

    const key = part.toolCallId ?? `${message.id}-${index}`;
    const timing = timings.get(key);
    const elapsedMs = timing ? Math.max(0, now - timing.start) : 0;
    const durationMs =
      timing?.end != null ? Math.max(0, timing.end - timing.start) : undefined;
    const isTimedOut =
      timing?.end == null && elapsedMs >= TOOL_CALL_TIMEOUT_MS;
    const presentation = isNoteToolName(name)
      ? noteToolPresentation[name]
      : null;
    const push = (
      row: Omit<ToolStatusRow, "key" | "name" | "durationMs">,
    ) =>
      rows.push({
        key,
        name: presentation?.label ?? name,
        durationMs,
        ...row,
      });
    const pendingLabel = (fallback: string) =>
      elapsedMs >= TOOL_SLOW_HINT_MS
        ? `${fallback}（已等待 ${formatToolDuration(elapsedMs)}）`
        : fallback;

    if (isTimedOut) {
      push({ label: "工具调用超时，请重试", isError: true });
      return;
    }

    if (part.state === "output-error") {
      push({
        label: part.errorText || presentation?.errorFallback || "调用失败",
        isError: true,
      });
      return;
    }

    if (part.state !== "output-available") {
      push({
        label: pendingLabel(presentation?.pending ?? "调用中…"),
        isPending: true,
      });
      return;
    }

    if (!presentation) {
      push({ label: "已完成" });
      return;
    }

    const output =
      part.output && typeof part.output === "object"
        ? (part.output as Record<string, unknown>)
        : null;
    const canOpenTool = name !== "delete_note" && name !== "read_note";
    const noteId =
      canOpenTool &&
      typeof output?.noteId === "string" &&
      !deletedNoteIds?.has(output.noteId)
        ? output.noteId
        : undefined;
    push({
      label: presentation.successLabel(output),
      noteId,
      folderId:
        noteId && typeof output?.folderId === "string"
          ? output.folderId
          : undefined,
    });
  });

  return rows;
}

const CURRENT_NOTE_WRITE_TOOLS = new Set<string>([
  "append_to_current_note",
  "replace_current_note",
]);

/** True while the assistant is preparing an append/replace on the open note. */
export function hasPendingCurrentNoteWrite(
  messages: FibernoteUIMessage[],
) {
  return messages.some((message) =>
    message.parts.some((raw) => {
      const part = raw as unknown as ToolPartLike;
      if (!CURRENT_NOTE_WRITE_TOOLS.has(toolNameOf(part))) return false;
      return (
        part.state !== "output-available" && part.state !== "output-error"
      );
    }),
  );
}

export function hasCompletedNoteToolInLastTurn(
  messages: FibernoteUIMessage[],
) {
  const lastUserIndex = messages
    .map((message) => message.role)
    .lastIndexOf("user");
  if (lastUserIndex < 0) return false;

  return messages.slice(lastUserIndex + 1).some(
    (message) =>
      message.role === "assistant" &&
      message.parts.some((raw) => {
        const part = raw as unknown as ToolPartLike;
        if (!isNoteToolName(toolNameOf(part))) return false;
        return (
          part.state === "output-available" || part.state === "output-error"
        );
      }),
  );
}
