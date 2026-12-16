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

export const searchNotesInputSchema = z.object({
  query: z.string().trim().min(1).max(200),
  limit: z.number().int().min(1).max(20).optional(),
  trash: z.boolean().optional(),
});

export const readNoteInputSchema = z.object({
  noteId: z.string().uuid(),
});

export const emptyNoteToolInputSchema = z.object({});

export const moveNoteInputSchema = z.object({
  noteId: z.string().uuid(),
  folder: z.string().trim().min(1).max(100),
});

export const deleteNoteInputSchema = z.object({
  noteId: z.string().uuid(),
});

export const restoreNoteInputSchema = z
  .object({
    noteIds: z.array(z.string().uuid()).max(50).optional(),
    all: z.boolean().optional(),
  })
  .refine(
    (input) => {
      if (input.noteIds !== undefined) {
        return input.noteIds.length > 0 && input.all !== true;
      }
      return input.all === true;
    },
    {
      message: "请指定非空的 noteIds 数组或将 all 设为 true，二者只能选其一",
    },
  );

export const updateNoteTagsInputSchema = z.object({
  noteId: z.string().uuid(),
  tags: z.array(z.string().trim().min(1).max(100)).min(1).max(10),
});

export const createTagInputSchema = z.object({
  name: z.string().trim().min(1).max(50),
});

export const openNoteInputSchema = z.object({
  noteId: z.string().uuid(),
});

export const createNoteOutputSchema = z.object({
  noteId: z.string(),
  folderId: z.string(),
  title: z.string(),
});

export const draftNoteOutputSchema = z.object({
  noteId: z.string(),
  saved: z.literal(false),
});

export const searchNotesOutputSchema = z.object({
  notes: z.array(
    z.object({
      noteId: z.string(),
      title: z.string(),
      folderId: z.string(),
      folderName: z.string(),
      updatedAt: z.string(),
      preview: z.string().optional(),
      trashed: z.boolean().optional(),
    }),
  ),
});

export const readNoteOutputSchema = z.object({
  noteId: z.string(),
  title: z.string(),
  folderId: z.string(),
  content: z.string(),
  chars: z.number(),
  truncated: z.boolean(),
});

export const folderListOutputSchema = z.object({
  folders: z.array(
    z.object({
      folderId: z.string(),
      name: z.string(),
      isDefault: z.boolean(),
    }),
  ),
});

export const tagListOutputSchema = z.object({
  tags: z.array(
    z.object({
      tagId: z.string(),
      name: z.string(),
    }),
  ),
});

export const moveNoteOutputSchema = z.object({
  noteId: z.string(),
  title: z.string(),
  folderId: z.string(),
  folderName: z.string(),
});

export const deleteNoteOutputSchema = z.object({
  noteId: z.string(),
  title: z.string(),
  trashed: z.literal(true),
});

export const restoreNoteOutputSchema = z.object({
  scope: z.enum(["note", "all"]),
  restored: z.number().int(),
  notes: z.array(
    z.object({
      noteId: z.string(),
      title: z.string(),
    }),
  ),
});

export const updateNoteTagsOutputSchema = z.object({
  noteId: z.string(),
  title: z.string(),
  tagIds: z.array(z.string()),
  tagNames: z.array(z.string()),
});

export const createTagOutputSchema = z.object({
  tagId: z.string(),
  name: z.string(),
});

export const openNoteOutputSchema = createNoteOutputSchema;

export const noteToolInputSchemas = {
  create_note: createNoteInputSchema,
  append_to_current_note: appendNoteInputSchema,
  replace_current_note: replaceNoteInputSchema,
  search_notes: searchNotesInputSchema,
  read_note: readNoteInputSchema,
  list_folders: emptyNoteToolInputSchema,
  list_tags: emptyNoteToolInputSchema,
  move_note: moveNoteInputSchema,
  delete_note: deleteNoteInputSchema,
  restore_note: restoreNoteInputSchema,
  add_tags: updateNoteTagsInputSchema,
  remove_tags: updateNoteTagsInputSchema,
  create_tag: createTagInputSchema,
  open_note: openNoteInputSchema,
} as const;

export const NOTE_TOOL_NAMES = [
  "create_note",
  "append_to_current_note",
  "replace_current_note",
  "search_notes",
  "read_note",
  "list_folders",
  "list_tags",
  "move_note",
  "delete_note",
  "restore_note",
  "add_tags",
  "remove_tags",
  "create_tag",
  "open_note",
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
  search_notes: tool({
    description:
      "按关键词搜索当前用户的笔记，返回可用的 noteId、标题和所在文件夹。默认搜索未删除笔记；需要查找回收站里的笔记时传 trash: true。当用户提到的笔记不在上下文里，或需要查找相关笔记、恢复回收站笔记时调用；不要编造 noteId。",
    inputSchema: searchNotesInputSchema,
    outputSchema: searchNotesOutputSchema,
  }),
  read_note: tool({
    description:
      "读取指定 noteId 的笔记标题和正文。通常在 search_notes 找到目标后调用；内容过长会截断。不要用它读取未通过搜索或用户明确给出的笔记。",
    inputSchema: readNoteInputSchema,
    outputSchema: readNoteOutputSchema,
  }),
  list_folders: tool({
    description:
      "列出当前工作区的文件夹及文件夹 id。需要了解可用文件夹，或把笔记移动到某个文件夹时调用。",
    inputSchema: emptyNoteToolInputSchema,
    outputSchema: folderListOutputSchema,
  }),
  list_tags: tool({
    description:
      "列出当前工作区的标签及标签 id。需要了解可用标签，或给笔记添加/移除标签时调用。",
    inputSchema: emptyNoteToolInputSchema,
    outputSchema: tagListOutputSchema,
  }),
  move_note: tool({
    description:
      "把一篇笔记移动到指定文件夹。folder 使用文件夹名称或 list_folders 返回的 id；只有笔记所有者可以移动。",
    inputSchema: moveNoteInputSchema,
    outputSchema: moveNoteOutputSchema,
  }),
  delete_note: tool({
    description:
      "把指定 noteId 的笔记移入回收站（软删除，可在回收站恢复）。仅在用户明确要求删除某篇笔记时调用；只有笔记所有者可以删除。不确定目标时先搜索确认，不要编造或猜测 noteId。",
    inputSchema: deleteNoteInputSchema,
    outputSchema: deleteNoteOutputSchema,
  }),
  restore_note: tool({
    description:
      "从回收站恢复笔记。恢复指定的一篇或多篇笔记时传 noteIds 数组；恢复当前用户回收站中的全部笔记时传 all: true。noteIds 与 all 必须二选一。仅在用户明确要求恢复回收站笔记时调用；只有笔记所有者可以恢复。按标题恢复但不知道 noteId 时，先调用 search_notes（传 trash: true）找到目标，不要编造 noteId。恢复后笔记回到原文件夹，原文件夹不存在时回到默认笔记。",
    inputSchema: restoreNoteInputSchema,
    outputSchema: restoreNoteOutputSchema,
  }),
  add_tags: tool({
    description:
      "给指定笔记添加标签。tags 传入已有标签名称或 list_tags 返回的 id；只有笔记所有者可以修改标签。",
    inputSchema: updateNoteTagsInputSchema,
    outputSchema: updateNoteTagsOutputSchema,
  }),
  remove_tags: tool({
    description:
      "从指定笔记移除标签。tags 传入已有标签名称或 list_tags 返回的 id；只有笔记所有者可以修改标签。",
    inputSchema: updateNoteTagsInputSchema,
    outputSchema: updateNoteTagsOutputSchema,
  }),
  create_tag: tool({
    description:
      "创建标签。用户要求添加的标签尚不存在时，先调用 create_tag，再用 add_tags 添加到笔记。标签名在账号内大小写不敏感唯一。",
    inputSchema: createTagInputSchema,
    outputSchema: createTagOutputSchema,
  }),
  open_note: tool({
    description:
      "在工作区中打开指定笔记。仅在用户明确要求打开、跳转或查看某篇笔记时调用；不要在同一轮里打开后再编辑。",
    inputSchema: openNoteInputSchema,
    outputSchema: openNoteOutputSchema,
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
  | z.infer<typeof draftNoteOutputSchema>
  | z.infer<typeof searchNotesOutputSchema>
  | z.infer<typeof readNoteOutputSchema>
  | z.infer<typeof folderListOutputSchema>
  | z.infer<typeof tagListOutputSchema>
  | z.infer<typeof moveNoteOutputSchema>
  | z.infer<typeof deleteNoteOutputSchema>
  | z.infer<typeof restoreNoteOutputSchema>
  | z.infer<typeof updateNoteTagsOutputSchema>
  | z.infer<typeof createTagOutputSchema>
  | z.infer<typeof openNoteOutputSchema>;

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
  search_notes: {
    label: "搜索笔记",
    pending: "正在搜索笔记…",
    errorFallback: "搜索笔记失败",
    successLabel: (output) => {
      const count = Array.isArray(output?.notes) ? output.notes.length : 0;
      return `找到 ${count} 篇笔记`;
    },
  },
  read_note: {
    label: "读取笔记",
    pending: "正在读取笔记…",
    errorFallback: "读取笔记失败",
    successLabel: (output) =>
      typeof output?.title === "string" ? `已读取《${output.title}》` : "已读取笔记",
  },
  list_folders: {
    label: "列出文件夹",
    pending: "正在读取文件夹…",
    errorFallback: "读取文件夹失败",
    successLabel: (output) => {
      const count = Array.isArray(output?.folders) ? output.folders.length : 0;
      return `共 ${count} 个文件夹`;
    },
  },
  list_tags: {
    label: "列出标签",
    pending: "正在读取标签…",
    errorFallback: "读取标签失败",
    successLabel: (output) => {
      const count = Array.isArray(output?.tags) ? output.tags.length : 0;
      return `共 ${count} 个标签`;
    },
  },
  move_note: {
    label: "移动笔记",
    pending: "正在移动笔记…",
    errorFallback: "移动笔记失败",
    successLabel: (output) =>
      typeof output?.folderName === "string"
        ? `已移动到《${output.folderName}》`
        : "已移动笔记",
  },
  delete_note: {
    label: "删除笔记",
    pending: "正在移入回收站…",
    errorFallback: "删除笔记失败",
    successLabel: (output) =>
      typeof output?.title === "string"
        ? `已移入回收站《${output.title}》`
        : "已移入回收站",
  },
  restore_note: {
    label: "恢复笔记",
    pending: "正在恢复笔记…",
    errorFallback: "恢复笔记失败",
    successLabel: (output) => {
      const count = typeof output?.restored === "number" ? output.restored : 0;
      if (output?.scope === "all") {
        return count > 0 ? `已恢复 ${count} 篇笔记` : "回收站没有可恢复的笔记";
      }
      if (count > 1) return `已恢复 ${count} 篇笔记`;
      const first = Array.isArray(output?.notes) ? output.notes[0] : null;
      if (
        first &&
        typeof first === "object" &&
        "title" in first &&
        typeof first.title === "string"
      ) {
        return `已恢复《${first.title}》`;
      }
      return "已恢复笔记";
    },
  },
  add_tags: {
    label: "添加标签",
    pending: "正在添加标签…",
    errorFallback: "添加标签失败",
    successLabel: (output) => {
      const names = Array.isArray(output?.tagNames) ? output.tagNames : [];
      return names.length > 0
        ? `已添加标签：${names.join("、")}`
        : "已添加标签";
    },
  },
  remove_tags: {
    label: "移除标签",
    pending: "正在移除标签…",
    errorFallback: "移除标签失败",
    successLabel: (output) => {
      const names = Array.isArray(output?.tagNames) ? output.tagNames : [];
      return names.length > 0
        ? `已移除标签：${names.join("、")}`
        : "已移除标签";
    },
  },
  create_tag: {
    label: "新建标签",
    pending: "正在创建标签…",
    errorFallback: "创建标签失败",
    successLabel: (output) =>
      typeof output?.name === "string" ? `已创建标签「${output.name}」` : "已创建标签",
  },
  open_note: {
    label: "打开笔记",
    pending: "正在打开笔记…",
    errorFallback: "打开笔记失败",
    successLabel: (output) =>
      typeof output?.title === "string" ? `已打开《${output.title}》` : "已打开笔记",
  },
};

/** Ask mode with attached notes can only read them to answer questions. */
export function createReadOnlyNoteTools(): ToolSet {
  return {
    read_note: noteToolDefinitions.read_note,
  };
}

/**
 * The model only sees tools the current note allows: append/replace need an
 * editable note, while create works with no note open and on read-only notes.
 */
export function createNoteTools(options: {
  canEditCurrentNote: boolean;
}): ToolSet {
  const tools: ToolSet = {
    create_note: noteToolDefinitions.create_note,
    search_notes: noteToolDefinitions.search_notes,
    read_note: noteToolDefinitions.read_note,
    list_folders: noteToolDefinitions.list_folders,
    list_tags: noteToolDefinitions.list_tags,
    move_note: noteToolDefinitions.move_note,
    delete_note: noteToolDefinitions.delete_note,
    restore_note: noteToolDefinitions.restore_note,
    add_tags: noteToolDefinitions.add_tags,
    remove_tags: noteToolDefinitions.remove_tags,
    create_tag: noteToolDefinitions.create_tag,
    open_note: noteToolDefinitions.open_note,
  };
  if (options.canEditCurrentNote) {
    tools.append_to_current_note =
      noteToolDefinitions.append_to_current_note;
    tools.replace_current_note = noteToolDefinitions.replace_current_note;
  }
  return tools;
}
