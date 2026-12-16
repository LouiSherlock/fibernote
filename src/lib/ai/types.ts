import type { FibernoteUIMessage } from "@/lib/ai/note-tools";

/** The note snapshot the editor shares with the AI panel. */
export interface AiNoteContext {
  id: string;
  title: string;
  content: string;
  folderId?: string;
}

export const MAX_OTHER_NOTES = 8;
export const MAX_ATTACHED_NOTES = MAX_OTHER_NOTES + 1;

/** Lightweight metadata for an attached note token in the composer. */
export interface AiAttachedNote {
  id: string;
  title: string;
}

/**
 * `ask` answers questions only and never touches the note; `edit` lets the
 * assistant prepare append/replace/create actions, as before.
 */
export type AiMode = "ask" | "edit";

/** An uploaded document the panel sends along with a message. */
export interface AiAttachment {
  id: string;
  name: string;
  content: string;
  chars: number;
  truncated: boolean;
}

export interface AiAttachmentResponse {
  name: string;
  markdown: string;
  chars: number;
  truncated: boolean;
}

export interface AiImageAttachment {
  id: string;
  name: string;
  key: string;
  url: string;
  mediaType: "image/png" | "image/jpeg" | "image/webp";
  size: number;
  isUploading?: boolean;
}

export interface AiImageUploadResponse {
  name: string;
  key: string;
  mediaType: "image/png" | "image/jpeg" | "image/webp";
  size: number;
  url: string;
  expiresAt: string;
}

export interface AiModelsResponse {
  models: string[];
  defaultModel: string;
  isConfigured: boolean;
}

/** Image metadata persisted with a message; URLs are re-signed on load. */
export interface AiConversationImageRecord {
  id: string;
  name: string;
  key: string;
  mediaType: "image/png" | "image/jpeg" | "image/webp";
  size: number;
}

export interface SaveAiConversationRequest {
  messages: {
    id: string;
    role: "user" | "assistant";
    parts: Record<string, unknown>[];
  }[];
  messageAttachments: Record<string, AiAttachment[]>;
  messageImages: Record<string, AiConversationImageRecord[]>;
  messageNotes: Record<string, AiAttachedNote[]>;
}

export interface AiConversationSummary {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
}

export interface AiConversationListResponse {
  conversations: AiConversationSummary[];
}

export interface AiConversationSnapshot {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messages: FibernoteUIMessage[];
  messageAttachments: Record<string, AiAttachment[]>;
  messageImages: Record<string, AiImageAttachment[]>;
  messageNotes: Record<string, AiAttachedNote[]>;
}

export interface AiConversationResponse {
  conversation: AiConversationSnapshot;
}

export interface SaveAiConversationResponse {
  conversation: AiConversationSummary;
}

/** Editor hooks the AI panel uses to apply prepared note content. */
export interface NoteEditorActions {
  appendContent: (content: string) => boolean;
  replaceContent: (content: string) => boolean;
  /** Sync tags already persisted by an AI tool into the open draft. */
  applyTagIds: (tagIds: string[]) => void;
}
