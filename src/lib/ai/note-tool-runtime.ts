import {
  appendNoteInputSchema,
  createFolderInputSchema,
  createNoteInputSchema,
  createTagInputSchema,
  deleteFolderInputSchema,
  deleteNoteInputSchema,
  deleteTagInputSchema,
  emptyNoteToolInputSchema,
  isNoteToolName,
  listNotesInputSchema,
  moveNoteInputSchema,
  openNoteInputSchema,
  readNoteInputSchema,
  readNotesInputSchema,
  renameFolderInputSchema,
  renameTagInputSchema,
  replaceNoteInputSchema,
  restoreNoteInputSchema,
  searchNotesInputSchema,
  setNotePinnedInputSchema,
  updateNoteTagsInputSchema,
  type NoteToolOutput,
} from "@/lib/ai/note-tools";

export const MAX_READ_NOTE_CHARS = 12_000;
export const MAX_READ_NOTES = 8;
export const MAX_READ_NOTES_TOTAL_CHARS = 30_000;

export interface NoteToolCall {
  toolCallId: string;
  toolName: string;
  input: unknown;
}

export interface NoteToolTurnContext {
  /** Scopes duplicate-create protection to one user turn. */
  turnId: string;
  /** The note that was open when this turn started, if any. */
  noteId: string | null;
  noteFolderId: string | null;
  activeFolderId: string | null;
  userText: string;
}

export interface CreateNoteToolInput {
  content: string;
  title?: string;
  folder?: string;
}

export interface CreateNoteToolResult {
  noteId: string;
  folderId: string;
  title: string;
}

export interface SearchNoteToolResult {
  noteId: string;
  title: string;
  folderId: string;
  folderName: string;
  updatedAt: string;
  isPinned: boolean;
  tagIds: string[];
  tagNames: string[];
  preview?: string;
  trashed?: boolean;
}

export interface ListNotesToolFilters {
  folder?: string;
  tag?: string;
  pinned?: boolean;
  trash?: boolean;
  limit?: number;
}

export interface SetNotePinnedToolResult {
  noteId: string;
  title: string;
  isPinned: boolean;
}

export interface ReadNoteToolResult {
  noteId: string;
  title: string;
  folderId: string;
  content: string;
}

export interface FolderToolResult {
  folderId: string;
  name: string;
  isDefault: boolean;
}

export interface FolderDeleteToolResult {
  folderId: string;
  name: string;
}

export interface TagToolResult {
  tagId: string;
  name: string;
}

export interface MoveNoteToolResult {
  noteId: string;
  title: string;
  folderId: string;
  folderName: string;
}

export interface DeleteNoteToolResult {
  noteId: string;
  title: string;
}

export interface RestoreNoteToolResult {
  noteId: string;
  title: string;
}

export interface UpdateTagsToolResult {
  noteId: string;
  title: string;
  tagIds: string[];
  tagNames: string[];
}

/** Real workspace operations the browser runtime executes tools against. */
export interface NoteToolPort {
  createNote(
    input: CreateNoteToolInput,
    context: NoteToolTurnContext,
  ): Promise<CreateNoteToolResult>;
  appendDraft(noteId: string, content: string): void;
  replaceDraft(noteId: string, content: string): void;
  searchNotes(
    query: string,
    limit: number,
    trash?: boolean,
  ): Promise<SearchNoteToolResult[]>;
  readNote(noteId: string): Promise<ReadNoteToolResult>;
  listNotes(filters: ListNotesToolFilters): Promise<SearchNoteToolResult[]>;
  setNotePinned(
    noteId: string,
    isPinned: boolean,
  ): Promise<SetNotePinnedToolResult>;
  listFolders(): Promise<FolderToolResult[]>;
  listTags(): Promise<TagToolResult[]>;
  moveNote(noteId: string, folder: string): Promise<MoveNoteToolResult>;
  deleteNote(noteId: string): Promise<DeleteNoteToolResult>;
  restoreNotes(noteIds: string[]): Promise<RestoreNoteToolResult[]>;
  restoreAllTrash(): Promise<RestoreNoteToolResult[]>;
  addTags(noteId: string, tags: string[]): Promise<UpdateTagsToolResult>;
  removeTags(noteId: string, tags: string[]): Promise<UpdateTagsToolResult>;
  createTag(name: string): Promise<TagToolResult>;
  createFolder(name: string): Promise<FolderToolResult>;
  renameFolder(folder: string, name: string): Promise<FolderToolResult>;
  deleteFolder(folder: string): Promise<FolderDeleteToolResult>;
  renameTag(tag: string, name: string): Promise<TagToolResult>;
  deleteTag(tag: string): Promise<TagToolResult>;
  openNote(noteId: string): Promise<CreateNoteToolResult>;
}

export interface NoteToolRuntime {
  run(
    toolCall: NoteToolCall,
    context: NoteToolTurnContext,
    port: NoteToolPort,
  ): Promise<NoteToolOutput>;
  reset(): void;
}

/**
 * Client-side tool executor. Calls run in arrival order so multiple draft
 * edits never race, and duplicate calls are folded into a single real action.
 */
export function createNoteToolRuntime(): NoteToolRuntime {
  const executedCalls = new Map<string, Promise<NoteToolOutput>>();
  const createdBySignature = new Map<string, Promise<CreateNoteToolResult>>();
  let queue: Promise<unknown> = Promise.resolve();

  function enqueue<T>(task: () => Promise<T>): Promise<T> {
    const result = queue.then(task, task);
    queue = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  }

  async function execute(
    toolCall: NoteToolCall,
    context: NoteToolTurnContext,
    port: NoteToolPort,
  ): Promise<NoteToolOutput> {
    if (!isNoteToolName(toolCall.toolName)) {
      throw new Error("未知的笔记工具。");
    }

    switch (toolCall.toolName) {
      case "create_note": {
        const parsed = createNoteInputSchema.safeParse(toolCall.input);
        if (!parsed.success) throw new Error("工具参数无效。");
        const input = parsed.data;
        const signature = `${context.turnId}\u0000${input.title ?? ""}\u0000${input.content}`;
        const existing = createdBySignature.get(signature);
        if (existing) return existing;

        const creation = (async () => {
          try {
            return await port.createNote(input, context);
          } catch (error) {
            createdBySignature.delete(signature);
            throw error;
          }
        })();
        createdBySignature.set(signature, creation);
        return creation;
      }

      case "append_to_current_note": {
        const parsed = appendNoteInputSchema.safeParse(toolCall.input);
        if (!parsed.success) throw new Error("工具参数无效。");
        if (!context.noteId) {
          throw new Error("当前没有打开可写入的笔记。");
        }
        port.appendDraft(context.noteId, parsed.data.content);
        return { noteId: context.noteId, saved: false };
      }

      case "replace_current_note": {
        const parsed = replaceNoteInputSchema.safeParse(toolCall.input);
        if (!parsed.success) throw new Error("工具参数无效。");
        if (!context.noteId) {
          throw new Error("当前没有打开可写入的笔记。");
        }
        port.replaceDraft(context.noteId, parsed.data.content);
        return { noteId: context.noteId, saved: false };
      }

      case "search_notes": {
        const parsed = searchNotesInputSchema.safeParse(toolCall.input);
        if (!parsed.success) throw new Error("工具参数无效。");
        const notes = await port.searchNotes(
          parsed.data.query,
          parsed.data.limit ?? 8,
          parsed.data.trash === true,
        );
        return { notes };
      }

      case "read_note": {
        const parsed = readNoteInputSchema.safeParse(toolCall.input);
        if (!parsed.success) throw new Error("工具参数无效。");
        const note = await port.readNote(parsed.data.noteId);
        return {
          noteId: note.noteId,
          title: note.title,
          folderId: note.folderId,
          content: note.content.slice(0, MAX_READ_NOTE_CHARS),
          chars: note.content.length,
          truncated: note.content.length > MAX_READ_NOTE_CHARS,
        };
      }

      case "read_notes": {
        const parsed = readNotesInputSchema.safeParse(toolCall.input);
        if (!parsed.success) throw new Error("工具参数无效。");
        const noteIds = Array.from(new Set(parsed.data.noteIds));
        const notes = await Promise.all(
          noteIds.map((noteId) => port.readNote(noteId)),
        );
        const perNoteLimit = Math.min(
          MAX_READ_NOTE_CHARS,
          Math.floor(MAX_READ_NOTES_TOTAL_CHARS / notes.length),
        );
        return {
          notes: notes.map((note) => ({
            noteId: note.noteId,
            title: note.title,
            folderId: note.folderId,
            content: note.content.slice(0, perNoteLimit),
            chars: note.content.length,
            truncated: note.content.length > perNoteLimit,
          })),
        };
      }

      case "list_notes": {
        const parsed = listNotesInputSchema.safeParse(toolCall.input);
        if (!parsed.success) throw new Error("工具参数无效。");
        return { notes: await port.listNotes(parsed.data) };
      }

      case "set_note_pinned": {
        const parsed = setNotePinnedInputSchema.safeParse(toolCall.input);
        if (!parsed.success) throw new Error("工具参数无效。");
        return port.setNotePinned(parsed.data.noteId, parsed.data.isPinned);
      }

      case "list_folders": {
        const parsed = emptyNoteToolInputSchema.safeParse(toolCall.input);
        if (!parsed.success) throw new Error("工具参数无效。");
        return { folders: await port.listFolders() };
      }

      case "list_tags": {
        const parsed = emptyNoteToolInputSchema.safeParse(toolCall.input);
        if (!parsed.success) throw new Error("工具参数无效。");
        return { tags: await port.listTags() };
      }

      case "move_note": {
        const parsed = moveNoteInputSchema.safeParse(toolCall.input);
        if (!parsed.success) throw new Error("工具参数无效。");
        return port.moveNote(parsed.data.noteId, parsed.data.folder);
      }

      case "delete_note": {
        const parsed = deleteNoteInputSchema.safeParse(toolCall.input);
        if (!parsed.success) throw new Error("工具参数无效。");
        const deleted = await port.deleteNote(parsed.data.noteId);
        return {
          noteId: deleted.noteId,
          title: deleted.title,
          trashed: true,
        };
      }

      case "restore_note": {
        const parsed = restoreNoteInputSchema.safeParse(toolCall.input);
        if (!parsed.success) throw new Error("工具参数无效。");
        if (parsed.data.all) {
          const notes = await port.restoreAllTrash();
          return { scope: "all", restored: notes.length, notes };
        }
        if (!parsed.data.noteIds?.length) throw new Error("工具参数无效。");
        const notes = await port.restoreNotes(parsed.data.noteIds);
        return { scope: "note", restored: notes.length, notes };
      }

      case "add_tags": {
        const parsed = updateNoteTagsInputSchema.safeParse(toolCall.input);
        if (!parsed.success) throw new Error("工具参数无效。");
        return port.addTags(parsed.data.noteId, parsed.data.tags);
      }

      case "remove_tags": {
        const parsed = updateNoteTagsInputSchema.safeParse(toolCall.input);
        if (!parsed.success) throw new Error("工具参数无效。");
        return port.removeTags(parsed.data.noteId, parsed.data.tags);
      }

      case "create_tag": {
        const parsed = createTagInputSchema.safeParse(toolCall.input);
        if (!parsed.success) throw new Error("工具参数无效。");
        return port.createTag(parsed.data.name);
      }

      case "create_folder": {
        const parsed = createFolderInputSchema.safeParse(toolCall.input);
        if (!parsed.success) throw new Error("工具参数无效。");
        return port.createFolder(parsed.data.name);
      }

      case "rename_folder": {
        const parsed = renameFolderInputSchema.safeParse(toolCall.input);
        if (!parsed.success) throw new Error("工具参数无效。");
        return port.renameFolder(parsed.data.folder, parsed.data.name);
      }

      case "delete_folder": {
        const parsed = deleteFolderInputSchema.safeParse(toolCall.input);
        if (!parsed.success) throw new Error("工具参数无效。");
        const deleted = await port.deleteFolder(parsed.data.folder);
        return { ...deleted, deleted: true as const };
      }

      case "rename_tag": {
        const parsed = renameTagInputSchema.safeParse(toolCall.input);
        if (!parsed.success) throw new Error("工具参数无效。");
        return port.renameTag(parsed.data.tag, parsed.data.name);
      }

      case "delete_tag": {
        const parsed = deleteTagInputSchema.safeParse(toolCall.input);
        if (!parsed.success) throw new Error("工具参数无效。");
        const deleted = await port.deleteTag(parsed.data.tag);
        return { ...deleted, deleted: true as const };
      }

      case "open_note": {
        const parsed = openNoteInputSchema.safeParse(toolCall.input);
        if (!parsed.success) throw new Error("工具参数无效。");
        return port.openNote(parsed.data.noteId);
      }
    }
  }

  return {
    run(toolCall, context, port) {
      const existing = executedCalls.get(toolCall.toolCallId);
      if (existing) return existing;
      const result = enqueue(() => execute(toolCall, context, port));
      executedCalls.set(toolCall.toolCallId, result);
      return result;
    },
    reset() {
      executedCalls.clear();
      createdBySignature.clear();
      queue = Promise.resolve();
    },
  };
}
