/** The note snapshot the editor shares with the AI panel. */
export interface AiNoteContext {
  id: string;
  title: string;
  content: string;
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

export type AiNoteAction =
  | { type: "append" | "replace"; content: string; noteId?: string }
  | {
      type: "create";
      content: string;
      title: string;
      folderId?: string;
    };

export interface AiNoteActionResult {
  noteId?: string;
  folderId?: string;
  title?: string;
  error?: string;
}

/** Editor hooks the AI panel uses to apply prepared note content. */
export interface NoteEditorActions {
  appendContent: (content: string) => boolean;
  replaceContent: (content: string) => boolean;
}
