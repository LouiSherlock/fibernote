import { validateUIMessages } from "ai";
import { parseAiChatRequest, streamAssistantReply } from "@/lib/ai/assist";
import { asAiError } from "@/lib/ai/client";
import { AiError, toErrorBody } from "@/lib/ai/errors";
import { hasImageParts, keepOwnedImageParts } from "@/lib/ai/image-parts";
import {
  createNoteTools,
  createReadOnlyNoteTools,
} from "@/lib/ai/note-tools";
import { checkAiRateLimit } from "@/lib/ai/rate-limit";
import { readModel, isVisionModel } from "@/lib/ai/settings";
import { requireNoteAccess, type NoteRole } from "@/lib/note-access";
import { requireUser, unauthorized } from "@/lib/session";
import { listFolders } from "@/lib/workspace-server";

export const maxDuration = 60;

export async function POST(request: Request) {
  const user = await requireUser(request);
  if (!user) return unauthorized();

  const limit = checkAiRateLimit(user.id);
  if (limit.limited) {
    return Response.json(
      {
        error: "AI 使用有点频繁，请稍后再试。",
        code: "rate_limited",
      },
      {
        status: 429,
        headers: { "Retry-After": String(limit.retryAfter) },
      },
    );
  }

  try {
    const body = await request.json().catch(() => null);
    const input = parseAiChatRequest(body);

    // The client sends attached note metadata only. Verify read access for
    // every attached note and keep a safe title fallback; the browser runtime
    // still fetches contents through read_note.
    const attachedAccess: { id: string; title: string; role: NoteRole }[] = [];
    for (const attachedNote of input.attachedNotes ?? []) {
      const access = await requireNoteAccess(request, attachedNote.id, "read");
      if (!access.ok) return access.response;
      attachedAccess.push({
        id: attachedNote.id,
        title: attachedNote.title || access.note.title,
        role: access.role,
      });
    }
    const hasAttachedNotes = attachedAccess.length > 0;

    let messages;
    try {
      messages = await validateUIMessages({ messages: input.messages });
    } catch {
      throw new AiError("invalid-request", "对话内容无效。");
    }
    // Signed image URLs expire after 7 days; keep them as-is (no re-signing)
    // but drop references that are not ours.
    messages = keepOwnedImageParts(messages, user.id);

    const model = readModel({ model: input.model });
    if (hasImageParts(messages) && !isVisionModel(model)) {
      throw new AiError(
        "invalid-request",
        "当前模型不支持图片，请切换支持视觉的模型。",
      );
    }

    // No attached notes means a pure Q&A turn: no tools, no folder catalog and
    // no note context. With attachments, ask mode may only read them, while
    // edit mode exposes the workspace tools within the checked permissions.
    const isEditMode = input.mode !== "ask";
    const canEditAttachedNote = attachedAccess.some(
      (entry) => entry.role !== "viewer",
    );
    const tools = !hasAttachedNotes
      ? undefined
      : isEditMode
        ? createNoteTools({ canEditCurrentNote: canEditAttachedNote })
        : createReadOnlyNoteTools();
    const folders =
      hasAttachedNotes && isEditMode ? await listFolders(user.id) : [];
    // The workspace's open folder decides where a new note lands; an unknown
    // id (folder deleted meanwhile) falls back to the note's own folder.
    const activeFolderId =
      input.folderId && folders.some((folder) => folder.id === input.folderId)
        ? input.folderId
        : undefined;
    const activeFolder = activeFolderId
      ? (folders.find((folder) => folder.id === activeFolderId) ?? null)
      : null;

    const result = await streamAssistantReply({
      messages,
      attachedNotes: attachedAccess.map(({ id, title }) => ({ id, title })),
      attachments: input.attachments,
      model,
      mode: input.mode,
      signal: request.signal,
      tools,
      folders,
      activeFolder,
      canEditAttachedNote,
    });

    return result.toUIMessageStreamResponse({
      onError: (error) => {
        // Provider transport errors reach this callback raw; normalize them
        // so the client gets a useful network message instead of the generic
        // "server failed" fallback.
        return toErrorBody(asAiError(error) ?? error).body.error;
      },
    });
  } catch (error) {
    const { status, body: errorBody } = toErrorBody(error);
    return Response.json(errorBody, { status });
  }
}
