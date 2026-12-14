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
