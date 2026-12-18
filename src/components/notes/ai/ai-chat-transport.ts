import { DefaultChatTransport } from "ai";
import type { FibernoteUIMessage } from "@/lib/ai/note-tools";
import type {
  AiAttachment,
  AiConversationImageRecord,
  AiMode,
} from "@/lib/ai/types";

export interface TurnRequestBody {
  conversationId: string;
  assistantMessageId: string;
  /** Unified attached notes (current note + other notes); contents via tools. */
  attachedNotes?: { id: string; title: string }[];
  folderId?: string;
  attachments?: { name: string; content: string }[];
  messageAttachments?: AiAttachment[];
  messageImages?: AiConversationImageRecord[];
  model?: string;
  mode: AiMode;
}

async function aiFetch(input: RequestInfo | URL, init?: RequestInit) {
  const response = await fetch(input, init);
  if (response.status === 401) {
    window.dispatchEvent(new Event("cloud-notes:unauthorized"));
  }
  if (!response.ok) {
    const data = (await response.json().catch(() => null)) as {
      error?: string;
    } | null;
    throw new Error(data?.error ?? "AI 请求失败，请稍后重试。");
  }
  return response;
}

/**
 * Automatic tool continuation does not reuse sendMessage's body, so every
 * request reads the current turn config (attached notes, model, mode, attachments).
 */
export class FibernoteChatTransport extends DefaultChatTransport<FibernoteUIMessage> {
  private requestBody: TurnRequestBody | null = null;

  constructor() {
    super({
      api: "/api/ai/chat",
      fetch: aiFetch,
      prepareSendMessagesRequest: ({ messages }) => ({
        body: {
          ...(this.requestBody ?? {}),
          messages,
        },
      }),
    });
  }

  setRequestBody(body: TurnRequestBody | null) {
    this.requestBody = body;
  }
}
