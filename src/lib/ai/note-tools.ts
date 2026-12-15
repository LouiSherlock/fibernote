import {
  tool,
  type InferUITools,
  type ToolSet,
  type UIMessage,
} from "ai";
import { z } from "zod";

export const MAX_NOTE_TOOL_CONTENT = 100_000;

export const createNoteInputSchema = z.object({
  content: z.string().min(1).max(MAX_NOTE_TOOL_CONTENT),
  title: z.string().max(500).optional(),
  folder: z.string().max(100).optional(),
});

export const appendNoteInputSchema = z.object({
  content: z.string().min(1).max(MAX_NOTE_TOOL_CONTENT),
});

export const replaceNoteInputSchema = appendNoteInputSchema;

export const createNoteOutputSchema = z.object({
  noteId: z.string(),
  folderId: z.string(),
  title: z.string(),
});

export const draftNoteOutputSchema = z.object({
  noteId: z.string(),
  saved: z.literal(false),
});

export const noteToolInputSchemas = {
  create_note: createNoteInputSchema,
  append_to_current_note: appendNoteInputSchema,
  replace_current_note: replaceNoteInputSchema,
} as const;

export const NOTE_TOOL_NAMES = [
  "create_note",
  "append_to_current_note",
  "replace_current_note",
] as const;

export type NoteToolName = (typeof NOTE_TOOL_NAMES)[number];

export function isNoteToolName(name: string): name is NoteToolName {
  return (NOTE_TOOL_NAMES as readonly string[]).includes(name);
}

/**
 * Tool definitions are shared by the chat route (what the model can call) and
 * the browser runtime (validation, execution, presentation). None of them carry
 * a server execute: the browser performs the real work and reports the result
 * through `addToolOutput`.
 */
export const noteToolDefinitions = {
  create_note: tool({
    description:
      "在当前用户空间新建并保存一篇笔记。默认放在用户当前所在文件夹；只有用户明确要求换到其他文件夹时才传 folder。标题留空时取正文的一级标题。仅在用户要求新建笔记或单独写一篇内容时调用，一次回复最多调用一次。",
    inputSchema: createNoteInputSchema,
    outputSchema: createNoteOutputSchema,
  }),
  append_to_current_note: tool({
    description:
      "把一段 Markdown 正文追加到当前笔记末尾。仅在用户明确要求续写、补充或添加内容时调用。内容会立即写入当前笔记草稿，不会自动保存，用户仍可撤销或保存。",
    inputSchema: appendNoteInputSchema,
    outputSchema: draftNoteOutputSchema,
  }),
  replace_current_note: tool({
    description:
      "用一段新的 Markdown 正文替换当前笔记的全部正文。仅在用户明确要求重写、改写整篇笔记或替换全文时调用。内容会立即写入当前笔记草稿，不会自动保存，原有正文在用户保存前仍可撤销。",
    inputSchema: replaceNoteInputSchema,
    outputSchema: draftNoteOutputSchema,
  }),
} as const;

export type FibernoteTools = typeof noteToolDefinitions;
export type FibernoteUIMessage = UIMessage<
  unknown,
  Record<string, unknown>,
  InferUITools<FibernoteTools>
>;
export type NoteToolOutput =
  | z.infer<typeof createNoteOutputSchema>
  | z.infer<typeof draftNoteOutputSchema>;

export interface NoteToolPresentation {
  label: string;
  pending: string;
  errorFallback: string;
  successLabel: (output: Record<string, unknown> | null) => string;
}

export const noteToolPresentation: Record<NoteToolName, NoteToolPresentation> = {
  create_note: {
    label: "新建笔记",
    pending: "正在生成新笔记内容…",
    errorFallback: "新建笔记失败",
    successLabel: (output) => {
      const title =
        typeof output?.title === "string" && output.title.trim()
          ? output.title.trim()
          : "无标题";
      return `已创建《${title}》`;
    },
  },
  append_to_current_note: {
    label: "追加到当前笔记",
    pending: "正在生成追加内容…",
    errorFallback: "写入笔记失败",
    successLabel: () => "已写入笔记草稿（未保存）",
  },
  replace_current_note: {
    label: "替换当前笔记",
    pending: "正在生成替换内容…",
    errorFallback: "写入笔记失败",
    successLabel: () => "已替换笔记草稿（未保存）",
  },
};

/**
 * The model only sees tools the current note allows: append/replace need an
 * editable note, while create works with no note open and on read-only notes.
 */
export function createNoteTools(options: {
  canEditCurrentNote: boolean;
}): ToolSet {
  const tools: ToolSet = {
    create_note: noteToolDefinitions.create_note,
  };
  if (options.canEditCurrentNote) {
    tools.append_to_current_note =
      noteToolDefinitions.append_to_current_note;
    tools.replace_current_note = noteToolDefinitions.replace_current_note;
  }
  return tools;
}
