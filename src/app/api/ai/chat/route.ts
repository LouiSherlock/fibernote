import { isTextUIPart, validateUIMessages } from "ai";
import { parseAiChatRequest, streamAssistantReply } from "@/lib/ai/assist";
import { asAiError } from "@/lib/ai/client";
import { AiError, toErrorBody } from "@/lib/ai/errors";
import { hasImageParts, keepOwnedImageParts } from "@/lib/ai/image-parts";
import { createNoteTools } from "@/lib/ai/note-tools";
import { checkAiRateLimit } from "@/lib/ai/rate-limit";
import { readModel, isVisionModel } from "@/lib/ai/settings";
import { requireNoteAccess, type NoteAccess } from "@/lib/note-access";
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

    // Defense in depth: the client sends the current draft, but only notes the
    // user may read are allowed as conversation context.
    let noteAccess: NoteAccess | null = null;
    if (input.noteId) {
      const access = await requireNoteAccess(request, input.noteId, "read");
      if (!access.ok) return access.response;
      noteAccess = { note: access.note, role: access.role };
    }

    let messages;
    try {
      messages = await validateUIMessages({ messages: input.messages });
    } catch {
      throw new AiError("invalid-request", "对话内容无效。");
    }
    // Signed image URLs expire after an hour; keep them as-is (no re-signing)
    // but drop references that are not ours.
    messages = keepOwnedImageParts(messages, user.id);

    const model = readModel({ model: input.model });
    if (hasImageParts(messages) && !isVisionModel(model)) {
      throw new AiError(
        "invalid-request",
        "当前模型不支持图片，请切换支持视觉的模型。",
      );
    }

    // Ask mode answers questions only: no tools, no folder catalog, nothing
    // that could write to the workspace.
    const isEditMode = input.mode !== "ask";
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
    const lastUserMessage = [...messages]
      .reverse()
      .find((message) => message.role === "user");
    const userText =
      lastUserMessage?.parts
        .filter(isTextUIPart)
        .map((part) => part.text)
        .join("\n") ?? "";
    const tools = isEditMode
      ? createNoteTools({
          access: noteAccess,
          folders,
          activeFolderId,
          userText,
        })
      : undefined;

    const result = await streamAssistantReply({
      messages,
      note: input.note,
      attachments: input.attachments,
      model,
      mode: input.mode,
      signal: request.signal,
      tools,
      folders,
      activeFolder,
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
