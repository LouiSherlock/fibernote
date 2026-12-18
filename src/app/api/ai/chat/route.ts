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
import { rateLimitUnavailableResponse } from "@/lib/rate-limit";
import { readModel, isVisionModel } from "@/lib/ai/settings";
import { requireOwnedNote } from "@/lib/note-access";
import { requireUser, unauthorized } from "@/lib/session";
import { listFolders } from "@/lib/workspace-server";

export const maxDuration = 60;

export async function POST(request: Request) {
  const user = await requireUser(request);
  if (!user) return unauthorized();

  let limit: Awaited<ReturnType<typeof checkAiRateLimit>>;
  try {
    limit = await checkAiRateLimit(user.id);
  } catch (error) {
    const unavailable = rateLimitUnavailableResponse(error);
    if (unavailable) return unavailable;
    throw error;
  }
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

    // The client sends attached note metadata only. Verify ownership of every
    // attached note and keep a safe title fallback; the browser runtime still
    // fetches contents through read_note.
    const attachedAccess: { id: string; title: string }[] = [];
    for (const attachedNote of input.attachedNotes ?? []) {
      const access = await requireOwnedNote(request, attachedNote.id);
      if (!access.ok) return access.response;
      attachedAccess.push({
        id: attachedNote.id,
        title: attachedNote.title || access.note.title,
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

    // Edit mode always exposes workspace tools so explicit requests such as
    // searching or restoring trash work without attaching a note; append and
    // replace stay gated on an editable attached note. Ask mode can only read
    // attached notes and has no tools when nothing is attached.
    const isEditMode = input.mode !== "ask";
    const canEditAttachedNote = hasAttachedNotes;
    const tools = isEditMode
      ? createNoteTools({
          canEditCurrentNote: hasAttachedNotes && canEditAttachedNote,
        })
      : hasAttachedNotes
        ? createReadOnlyNoteTools()
        : undefined;
    const folders = isEditMode ? await listFolders(user.id) : [];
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
