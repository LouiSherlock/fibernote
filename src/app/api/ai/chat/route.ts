import {
  lastAssistantMessageIsCompleteWithToolCalls,
  validateUIMessages,
} from "ai";
import { parseAiChatRequest, streamAssistantReply } from "@/lib/ai/assist";
import { asAiError } from "@/lib/ai/client";
import { AiError, toErrorBody } from "@/lib/ai/errors";
import {
  AiConversationError,
  beginAiChatTurn,
  finishAiAssistantMessage,
} from "@/lib/ai/conversation-server";
import {
  getAssistantMessageStatus,
  settleAbortedMessageParts,
} from "@/lib/ai/conversation-persistence";
import { hasImageParts, keepOwnedImageParts } from "@/lib/ai/image-parts";
import {
  createNoteTools,
  createReadOnlyNoteTools,
} from "@/lib/ai/note-tools";
import { checkAiRateLimit } from "@/lib/ai/rate-limit";
import { rateLimitUnavailableResponse } from "@/lib/rate-limit";
import { readModel, isVisionModel } from "@/lib/ai/settings";
import { getOwnedNotesByIds, noteNotFound } from "@/lib/note-access";
import { requireUser, unauthorized } from "@/lib/session";
import { listFolders } from "@/lib/workspace-server";
import type { FibernoteUIMessage } from "@/lib/ai/note-tools";

export const maxDuration = 60;

const MAX_CHAT_BODY_BYTES = 5 * 1024 * 1024;
const MAX_PARTS_PER_MESSAGE = 500;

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
    const rawBody = await request.text().catch(() => null);
    if (rawBody === null || Buffer.byteLength(rawBody, "utf8") > MAX_CHAT_BODY_BYTES) {
      throw new AiError("invalid-request", "对话内容过大，请精简后重试。");
    }
    let body: unknown = null;
    try {
      body = JSON.parse(rawBody);
    } catch {
      throw new AiError("invalid-request", "对话内容无效。");
    }
    const input = parseAiChatRequest(body);

    for (const rawMessage of input.messages) {
      if (
        rawMessage &&
        typeof rawMessage === "object" &&
        "parts" in rawMessage &&
        Array.isArray(rawMessage.parts) &&
        rawMessage.parts.length > MAX_PARTS_PER_MESSAGE
      ) {
        throw new AiError("invalid-request", "对话内容无效。");
      }
    }

    // The client sends attached note metadata only. Verify ownership in one
    // batch query and keep a safe title fallback; the browser runtime still
    // fetches contents through read_note.
    const requestedNotes = input.attachedNotes ?? [];
    const ownedNotes = await getOwnedNotesByIds(
      user.id,
      requestedNotes.map((note) => note.id),
    );
    const ownedById = new Map(ownedNotes.map((note) => [note.id, note]));
    const attachedAccess: { id: string; title: string }[] = [];
    for (const attachedNote of requestedNotes) {
      const note = ownedById.get(attachedNote.id);
      if (!note) return noteNotFound();
      attachedAccess.push({
        id: attachedNote.id,
        title: attachedNote.title || note.title,
      });
    }
    const hasAttachedNotes = attachedAccess.length > 0;
    const isEditMode = input.mode !== "ask";
    const canEditAttachedNote = hasAttachedNotes;
    const tools = isEditMode
      ? createNoteTools({
          canEditCurrentNote: hasAttachedNotes && canEditAttachedNote,
        })
      : hasAttachedNotes
        ? createReadOnlyNoteTools()
        : undefined;

    let messages: FibernoteUIMessage[];
    try {
      messages = await validateUIMessages<FibernoteUIMessage>({
        messages: input.messages,
        tools,
      });
    } catch {
      throw new AiError("invalid-request", "对话内容无效。");
    }
    // Keep only this user's supported image parts and re-sign S3 URLs so the
    // server never downloads attacker-supplied URLs on the model's behalf.
    messages = (await keepOwnedImageParts(messages, user.id)) as FibernoteUIMessage[];

    const model = readModel({ model: input.model });
    if (hasImageParts(messages) && !isVisionModel(model)) {
      throw new AiError(
        "invalid-request",
        "当前模型不支持图片，请切换支持视觉的模型。",
      );
    }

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

    const lastMessage = messages.at(-1);
    if (!lastMessage) throw new AiError("invalid-request", "对话内容无效。");

    let userMessage: FibernoteUIMessage | undefined;
    let assistantMessage: FibernoteUIMessage | undefined;
    if (lastMessage.role === "user") {
      userMessage = lastMessage;
    } else if (
      lastMessage.role === "assistant" &&
      lastMessage.id === input.assistantMessageId &&
      lastAssistantMessageIsCompleteWithToolCalls({ messages })
    ) {
      assistantMessage = lastMessage;
    } else {
      throw new AiError("invalid-request", "对话内容无效。");
    }

    await beginAiChatTurn({
      userId: user.id,
      conversationId: input.conversationId,
      assistantMessageId: input.assistantMessageId,
      userMessage,
      assistantMessage,
      attachments: input.messageAttachments,
      images: input.messageImages,
      notes: attachedAccess,
    });

    let result;
    try {
      result = await streamAssistantReply({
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
    } catch (error) {
      await finishAiAssistantMessage({
        userId: user.id,
        conversationId: input.conversationId,
        messageId: input.assistantMessageId,
        status: "failed",
      });
      throw error;
    }

    return result.toUIMessageStreamResponse({
      originalMessages: messages,
      generateMessageId: () => input.assistantMessageId,
      onEnd: async ({ responseMessage, isAborted, isCancelled, outcome }) => {
        const status = getAssistantMessageStatus({
          isAborted,
          isCancelled,
          outcome: outcome.status,
          message: responseMessage,
        });
        await finishAiAssistantMessage({
          userId: user.id,
          conversationId: input.conversationId,
          messageId: input.assistantMessageId,
          parts:
            status === "aborted"
              ? settleAbortedMessageParts(responseMessage.parts)
              : responseMessage.parts,
          status,
        });
      },
      onError: (error) => {
        // Provider transport errors reach this callback raw; normalize them
        // so the client gets a useful network message instead of the generic
        // "server failed" fallback.
        return toErrorBody(asAiError(error) ?? error).body.error;
      },
    });
  } catch (error) {
    if (error instanceof AiConversationError) {
      return Response.json({ error: error.code }, { status: error.status });
    }
    const { status, body: errorBody } = toErrorBody(error);
    return Response.json(errorBody, { status });
  }
}
