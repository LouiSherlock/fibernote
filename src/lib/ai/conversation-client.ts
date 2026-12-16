import type { FibernoteUIMessage } from "@/lib/ai/note-tools";
import type {
  AiAttachment,
  AiConversationImageRecord,
  AiConversationResponse,
  AiImageAttachment,
  SaveAiConversationRequest,
  SaveAiConversationResponse,
} from "@/lib/ai/types";
import { apiRequest } from "@/lib/api-client";

function currentConversationPath(noteId: string) {
  return `/api/notes/${noteId}/ai-conversations/current`;
}

export function fetchCurrentAiConversation(
  noteId: string,
  signal?: AbortSignal,
) {
  return apiRequest<AiConversationResponse>(currentConversationPath(noteId), {
    signal,
  });
}

export function buildAiConversationSaveRequest(input: {
  conversationId: string | null;
  messages: FibernoteUIMessage[];
  messageAttachments: Record<string, AiAttachment[]>;
  messageImages: Record<string, AiImageAttachment[]>;
}): SaveAiConversationRequest {
  const messageIds = new Set(input.messages.map((message) => message.id));
  const messages: SaveAiConversationRequest["messages"] = [];
  for (const message of input.messages) {
    if (message.role !== "user" && message.role !== "assistant") continue;
    messages.push({
      id: message.id,
      role: message.role,
      parts: message.parts as unknown as Record<string, unknown>[],
    });
  }

  const messageAttachments: Record<string, AiAttachment[]> = {};
  for (const [id, attachments] of Object.entries(input.messageAttachments)) {
    if (messageIds.has(id) && attachments.length > 0) {
      messageAttachments[id] = attachments;
    }
  }

  const messageImages: Record<string, AiConversationImageRecord[]> = {};
  for (const [id, images] of Object.entries(input.messageImages)) {
    if (!messageIds.has(id) || images.length === 0) continue;
    messageImages[id] = images.map((image) => ({
      id: image.id,
      name: image.name,
      key: image.key,
      mediaType: image.mediaType,
      size: image.size,
    }));
  }

  return {
    conversationId: input.conversationId,
    messages,
    messageAttachments,
    messageImages,
  };
}

export function saveCurrentAiConversation(
  noteId: string,
  body: SaveAiConversationRequest,
  options: { keepalive?: boolean } = {},
) {
  return apiRequest<SaveAiConversationResponse>(
    currentConversationPath(noteId),
    {
      method: "PUT",
      body,
      keepalive: options.keepalive,
    },
  );
}

export function clearCurrentAiConversation(noteId: string) {
  return apiRequest<void>(currentConversationPath(noteId), {
    method: "DELETE",
  });
}
