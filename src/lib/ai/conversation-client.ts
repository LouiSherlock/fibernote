import type { FibernoteUIMessage } from "@/lib/ai/note-tools";
import type {
  AiAttachment,
  AiAttachedNote,
  AiConversationImageRecord,
  AiConversationListResponse,
  AiConversationResponse,
  AiImageAttachment,
  SaveAiConversationRequest,
  SaveAiConversationResponse,
} from "@/lib/ai/types";
import { apiRequest } from "@/lib/api-client";

export function listAiConversations(signal?: AbortSignal) {
  return apiRequest<AiConversationListResponse>("/api/ai/conversations", {
    signal,
  });
}

export function fetchAiConversation(id: string, signal?: AbortSignal) {
  return apiRequest<AiConversationResponse>(`/api/ai/conversations/${id}`, {
    signal,
  });
}

export function buildAiConversationSaveRequest(input: {
  messages: FibernoteUIMessage[];
  messageAttachments: Record<string, AiAttachment[]>;
  messageImages: Record<string, AiImageAttachment[]>;
  messageNotes: Record<string, AiAttachedNote[]>;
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

  const messageNotes: Record<string, AiAttachedNote[]> = {};
  for (const [id, notes] of Object.entries(input.messageNotes)) {
    if (!messageIds.has(id) || notes.length === 0) continue;
    messageNotes[id] = notes.map((note) => ({
      id: note.id,
      title: note.title,
    }));
  }

  return {
    messages,
    messageAttachments,
    messageImages,
    messageNotes,
  };
}

export function createAiConversation(body: SaveAiConversationRequest) {
  return apiRequest<SaveAiConversationResponse>("/api/ai/conversations", {
    method: "POST",
    body,
  });
}

export function saveAiConversation(
  id: string,
  body: SaveAiConversationRequest,
  options: { keepalive?: boolean } = {},
) {
  return apiRequest<SaveAiConversationResponse>(
    `/api/ai/conversations/${id}`,
    {
      method: "PUT",
      body,
      keepalive: options.keepalive,
    },
  );
}

export function deleteAiConversation(id: string) {
  return apiRequest<void>(`/api/ai/conversations/${id}`, {
    method: "DELETE",
  });
}

export function clearAiConversations() {
  return apiRequest<void>("/api/ai/conversations", {
    method: "DELETE",
  });
}
