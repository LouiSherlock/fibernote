import {
  appendNoteInputSchema,
  createNoteInputSchema,
  isNoteToolName,
  replaceNoteInputSchema,
  type NoteToolOutput,
} from "@/lib/ai/note-tools";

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

/** Real workspace operations the browser runtime executes tools against. */
export interface NoteToolPort {
  createNote(
    input: CreateNoteToolInput,
    context: NoteToolTurnContext,
  ): Promise<CreateNoteToolResult>;
  appendDraft(noteId: string, content: string): void;
  replaceDraft(noteId: string, content: string): void;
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
