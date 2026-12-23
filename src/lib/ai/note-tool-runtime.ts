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
  /** Aborted when the turn is stopped, times out, or is replaced. */
  signal?: AbortSignal;
  /** Explicitly attached note ids the model may read in this turn. */
  allowedReadNoteIds?: readonly string[];
  /** Note ids surfaced by search/list tools during this turn. */
  discoveredNoteIds?: Set<string>;
  /** Whether the open attached note's unsaved draft can be returned. */
  allowLiveDraft?: boolean;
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
    signal?: AbortSignal,
  ): Promise<SearchNoteToolResult[]>;
  readNote(
    noteId: string,
    options?: { allowLiveDraft?: boolean; signal?: AbortSignal },
  ): Promise<ReadNoteToolResult>;
  listNotes(
    filters: ListNotesToolFilters,
    signal?: AbortSignal,
  ): Promise<SearchNoteToolResult[]>;
  setNotePinned(
    noteId: string,
    isPinned: boolean,
    signal?: AbortSignal,
  ): Promise<SetNotePinnedToolResult>;
  listFolders(signal?: AbortSignal): Promise<FolderToolResult[]>;
  listTags(signal?: AbortSignal): Promise<TagToolResult[]>;
  moveNote(
    noteId: string,
    folder: string,
    signal?: AbortSignal,
  ): Promise<MoveNoteToolResult>;
  deleteNote(
    noteId: string,
    signal?: AbortSignal,
  ): Promise<DeleteNoteToolResult>;
  restoreNotes(
    noteIds: string[],
    signal?: AbortSignal,
  ): Promise<RestoreNoteToolResult[]>;
  restoreAllTrash(signal?: AbortSignal): Promise<RestoreNoteToolResult[]>;
  addTags(
    noteId: string,
    tags: string[],
    signal?: AbortSignal,
  ): Promise<UpdateTagsToolResult>;
  removeTags(
    noteId: string,
    tags: string[],
    signal?: AbortSignal,
  ): Promise<UpdateTagsToolResult>;
  createTag(name: string, signal?: AbortSignal): Promise<TagToolResult>;
  createFolder(
    name: string,
    signal?: AbortSignal,
  ): Promise<FolderToolResult>;
  renameFolder(
    folder: string,
    name: string,
    signal?: AbortSignal,
  ): Promise<FolderToolResult>;
  deleteFolder(
    folder: string,
    signal?: AbortSignal,
  ): Promise<FolderDeleteToolResult>;
  renameTag(
    tag: string,
    name: string,
    signal?: AbortSignal,
  ): Promise<TagToolResult>;
  deleteTag(tag: string, signal?: AbortSignal): Promise<TagToolResult>;
  openNote(
    noteId: string,
    signal?: AbortSignal,
  ): Promise<CreateNoteToolResult>;
}

export interface NoteToolRuntime {
  run(
    toolCall: NoteToolCall,
    context: NoteToolTurnContext,
    port: NoteToolPort,
  ): Promise<NoteToolOutput>;
  /** Prevents queued and future tool calls of the given turn from executing. */
  cancelTurn(turnId: string): void;
  reset(): void;
}

export function createToolAbortError(
  message = "工具调用已取消。",
): Error {
  const error = new Error(message);
  error.name = "AbortError";
  return error;
}

function assertAbortable(context: NoteToolTurnContext) {
  if (context.signal?.aborted) throw createToolAbortError();
}

/**
 * Client-side tool executor. Calls run in arrival order so multiple draft
 * edits never race, and duplicate calls are folded into a single real action.
 */
export function createNoteToolRuntime(): NoteToolRuntime {
  const executedCalls = new Map<string, Promise<NoteToolOutput>>();
  const createdBySignature = new Map<string, Promise<CreateNoteToolResult>>();
  const cancelledTurnIds = new Set<string>();
  let queue: Promise<unknown> = Promise.resolve();
  let generation = 0;

  function isCancelled(
    turnId: string,
    signal: AbortSignal | undefined,
    taskGeneration: number,
  ) {
    return (
      signal?.aborted === true ||
      cancelledTurnIds.has(turnId) ||
      taskGeneration !== generation
    );
  }

  function enqueue<T>(
    task: () => Promise<T>,
    context: NoteToolTurnContext,
  ): Promise<T> {
    const taskGeneration = generation;
    const guarded = async () => {
      if (
        isCancelled(context.turnId, context.signal, taskGeneration)
      ) {
        throw createToolAbortError();
      }
      return task();
    };
    const result = queue.then(guarded, guarded);
    queue = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  }

  function assertReadableNoteId(noteId: string, context: NoteToolTurnContext) {
    if (!context.allowedReadNoteIds) return;
    if (context.allowedReadNoteIds.includes(noteId)) return;
    if (context.discoveredNoteIds?.has(noteId)) return;
    throw new Error("只能读取本轮已附加或通过搜索、列表发现的笔记。");
  }

  function rememberDiscovered(
    notes: Array<{ noteId: string }>,
    context: NoteToolTurnContext,
  ) {
    if (!context.discoveredNoteIds) return;
    for (const note of notes) context.discoveredNoteIds.add(note.noteId);
  }

  async function execute(
    toolCall: NoteToolCall,
    context: NoteToolTurnContext,
    port: NoteToolPort,
  ): Promise<NoteToolOutput> {
    if (!isNoteToolName(toolCall.toolName)) {
      throw new Error("未知的笔记工具。");
    }
    assertAbortable(context);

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
        assertAbortable(context);
        port.appendDraft(context.noteId, parsed.data.content);
        return { noteId: context.noteId, saved: false };
      }

      case "replace_current_note": {
        const parsed = replaceNoteInputSchema.safeParse(toolCall.input);
        if (!parsed.success) throw new Error("工具参数无效。");
        if (!context.noteId) {
          throw new Error("当前没有打开可写入的笔记。");
        }
        assertAbortable(context);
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
          context.signal,
        );
        rememberDiscovered(notes, context);
        return { notes };
      }

      case "read_note": {
        const parsed = readNoteInputSchema.safeParse(toolCall.input);
        if (!parsed.success) throw new Error("工具参数无效。");
        assertReadableNoteId(parsed.data.noteId, context);
        const note = await port.readNote(parsed.data.noteId, {
          signal: context.signal,
          allowLiveDraft:
            context.allowLiveDraft === true &&
            context.noteId === parsed.data.noteId,
        });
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
        for (const noteId of noteIds) assertReadableNoteId(noteId, context);
        const notes = await Promise.all(
          noteIds.map((noteId) =>
            port.readNote(noteId, {
              signal: context.signal,
              allowLiveDraft:
                context.allowLiveDraft === true &&
                context.noteId === noteId,
            }),
          ),
        );
        const perNoteLimit = Math.min(
          MAX_READ_NOTE_CHARS,
          Math.floor(MAX_READ_NOTES_TOTAL_CHARS / Math.max(1, notes.length)),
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
        const notes = await port.listNotes(parsed.data, context.signal);
        rememberDiscovered(notes, context);
        return { notes };
      }

      case "set_note_pinned": {
        const parsed = setNotePinnedInputSchema.safeParse(toolCall.input);
        if (!parsed.success) throw new Error("工具参数无效。");
        return port.setNotePinned(
          parsed.data.noteId,
          parsed.data.isPinned,
          context.signal,
        );
      }

      case "list_folders": {
        const parsed = emptyNoteToolInputSchema.safeParse(toolCall.input);
        if (!parsed.success) throw new Error("工具参数无效。");
        return { folders: await port.listFolders(context.signal) };
      }

      case "list_tags": {
        const parsed = emptyNoteToolInputSchema.safeParse(toolCall.input);
        if (!parsed.success) throw new Error("工具参数无效。");
        return { tags: await port.listTags(context.signal) };
      }

      case "move_note": {
        const parsed = moveNoteInputSchema.safeParse(toolCall.input);
        if (!parsed.success) throw new Error("工具参数无效。");
        return port.moveNote(
          parsed.data.noteId,
          parsed.data.folder,
          context.signal,
        );
      }

      case "delete_note": {
        const parsed = deleteNoteInputSchema.safeParse(toolCall.input);
        if (!parsed.success) throw new Error("工具参数无效。");
        const deleted = await port.deleteNote(parsed.data.noteId, context.signal);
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
          const notes = await port.restoreAllTrash(context.signal);
          return { scope: "all", restored: notes.length, notes };
        }
        if (!parsed.data.noteIds?.length) throw new Error("工具参数无效。");
        const notes = await port.restoreNotes(parsed.data.noteIds, context.signal);
        return { scope: "note", restored: notes.length, notes };
      }

      case "add_tags": {
        const parsed = updateNoteTagsInputSchema.safeParse(toolCall.input);
        if (!parsed.success) throw new Error("工具参数无效。");
        return port.addTags(parsed.data.noteId, parsed.data.tags, context.signal);
      }

      case "remove_tags": {
        const parsed = updateNoteTagsInputSchema.safeParse(toolCall.input);
        if (!parsed.success) throw new Error("工具参数无效。");
        return port.removeTags(
          parsed.data.noteId,
          parsed.data.tags,
          context.signal,
        );
      }

      case "create_tag": {
        const parsed = createTagInputSchema.safeParse(toolCall.input);
        if (!parsed.success) throw new Error("工具参数无效。");
        return port.createTag(parsed.data.name, context.signal);
      }

      case "create_folder": {
        const parsed = createFolderInputSchema.safeParse(toolCall.input);
        if (!parsed.success) throw new Error("工具参数无效。");
        return port.createFolder(parsed.data.name, context.signal);
      }

      case "rename_folder": {
        const parsed = renameFolderInputSchema.safeParse(toolCall.input);
        if (!parsed.success) throw new Error("工具参数无效。");
        return port.renameFolder(
          parsed.data.folder,
          parsed.data.name,
          context.signal,
        );
      }

      case "delete_folder": {
        const parsed = deleteFolderInputSchema.safeParse(toolCall.input);
        if (!parsed.success) throw new Error("工具参数无效。");
        const deleted = await port.deleteFolder(
          parsed.data.folder,
          context.signal,
        );
        return { ...deleted, deleted: true as const };
      }

      case "rename_tag": {
        const parsed = renameTagInputSchema.safeParse(toolCall.input);
        if (!parsed.success) throw new Error("工具参数无效。");
        return port.renameTag(parsed.data.tag, parsed.data.name, context.signal);
      }

      case "delete_tag": {
        const parsed = deleteTagInputSchema.safeParse(toolCall.input);
        if (!parsed.success) throw new Error("工具参数无效。");
        const deleted = await port.deleteTag(parsed.data.tag, context.signal);
        return { ...deleted, deleted: true as const };
      }

      case "open_note": {
        const parsed = openNoteInputSchema.safeParse(toolCall.input);
        if (!parsed.success) throw new Error("工具参数无效。");
        return port.openNote(parsed.data.noteId, context.signal);
      }
    }
  }

  return {
    run(toolCall, context, port) {
      const existing = executedCalls.get(toolCall.toolCallId);
      if (existing) return existing;
      const result = enqueue(() => execute(toolCall, context, port), context);
      executedCalls.set(toolCall.toolCallId, result);
      return result;
    },
    cancelTurn(turnId) {
      cancelledTurnIds.add(turnId);
      // Bound memory across long-lived runtimes.
      if (cancelledTurnIds.size > 500) {
        const oldest = cancelledTurnIds.values().next().value;
        if (oldest !== undefined) cancelledTurnIds.delete(oldest);
      }
    },
    reset() {
      generation += 1;
      executedCalls.clear();
      createdBySignature.clear();
      queue = Promise.resolve();
    },
  };
}
