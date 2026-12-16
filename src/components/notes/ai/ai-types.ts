import type { ResizableRegion } from "@astryxdesign/core/Resizable";
import type { NoteToolPort } from "@/lib/ai/note-tool-runtime";
import type { AiNoteContext } from "@/lib/ai/types";

export interface AiAssistantPanelProps {
  isOpen: boolean;
  isNarrow?: boolean;
  onClose: () => void;
  noteId: string | null;
  activeFolderId?: string | null;
  noteTitle?: string;
  getNoteContext: () => AiNoteContext | null;
  onBusyChange?: (busy: boolean) => void;
  /** True only while a tool is preparing content for the open note draft. */
  onWritingChange?: (writing: boolean) => void;
  onOpenNote?: (noteId: string, folderId?: string) => void;
  noteToolPort: NoteToolPort;
  resizable?: ResizableRegion;
  isResizing?: boolean;
  onExitComplete?: () => void;
}

export type AiAssistantContentProps = Omit<
  AiAssistantPanelProps,
  "isOpen" | "isNarrow" | "resizable" | "isResizing" | "onExitComplete"
>;
