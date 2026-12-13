/** The note snapshot the editor shares with the AI panel. */
export interface AiNoteContext {
  id: string;
  title: string;
  content: string;
}

export interface AiModelsResponse {
  models: string[];
  defaultModel: string;
  isConfigured: boolean;
}
