import { DefaultChatTransport } from "ai";
import type { FibernoteUIMessage } from "@/lib/ai/note-tools";
import type { AiMode } from "@/lib/ai/types";

export interface TurnRequestBody {
  noteId?: string;
  folderId?: string;
  note?: { title: string; content: string };
  attachments?: { name: string; content: string }[];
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
 * request reads the current turn config (note, model, mode, attachments).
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

  updateAttachedNote(note: { title: string; content: string }) {
    if (this.requestBody?.note) {
      this.requestBody.note = {
        title: note.title,
        content: note.content,
      };
    }
  }
}
