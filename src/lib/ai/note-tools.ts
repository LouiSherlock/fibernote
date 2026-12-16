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

export const readNotesInputSchema = z.object({
  noteIds: z.array(z.string().uuid()).min(1).max(8),
});

export const emptyNoteToolInputSchema = z.object({});

export const setNotePinnedInputSchema = z.object({
  noteId: z.string().uuid(),
  isPinned: z.boolean(),
});

export const listNotesInputSchema = z.object({
  folder: z.string().trim().min(1).max(100).optional(),
  tag: z.string().trim().min(1).max(100).optional(),
  pinned: z.boolean().optional(),
  trash: z.boolean().optional(),
  limit: z.number().int().min(1).max(50).optional(),
});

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

export const createFolderInputSchema = z.object({
  name: z.string().trim().min(1).max(50),
});

export const renameFolderInputSchema = z.object({
  folder: z.string().trim().min(1).max(100),
  name: z.string().trim().min(1).max(50),
});

export const deleteFolderInputSchema = z.object({
  folder: z.string().trim().min(1).max(100),
});

export const renameTagInputSchema = z.object({
  tag: z.string().trim().min(1).max(100),
  name: z.string().trim().min(1).max(50),
});

export const deleteTagInputSchema = z.object({
  tag: z.string().trim().min(1).max(100),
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

const noteListItemOutputSchema = z.object({
  noteId: z.string(),
  title: z.string(),
  folderId: z.string(),
  folderName: z.string(),
  updatedAt: z.string(),
  isPinned: z.boolean(),
  tagIds: z.array(z.string()),
  tagNames: z.array(z.string()),
  preview: z.string().optional(),
  trashed: z.boolean().optional(),
});

export const searchNotesOutputSchema = z.object({
  notes: z.array(noteListItemOutputSchema),
});

export const listNotesOutputSchema = searchNotesOutputSchema;

export const readNoteOutputSchema = z.object({
  noteId: z.string(),
  title: z.string(),
  folderId: z.string(),
  content: z.string(),
  chars: z.number(),
  truncated: z.boolean(),
});

export const readNotesOutputSchema = z.object({
  notes: z.array(readNoteOutputSchema),
});

export const setNotePinnedOutputSchema = z.object({
  noteId: z.string(),
  title: z.string(),
  isPinned: z.boolean(),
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

export const folderOutputSchema = z.object({
  folderId: z.string(),
  name: z.string(),
  isDefault: z.boolean(),
});

export const deleteFolderOutputSchema = z.object({
  folderId: z.string(),
  name: z.string(),
  deleted: z.literal(true),
});

export const deleteTagOutputSchema = z.object({
  tagId: z.string(),
  name: z.string(),
  deleted: z.literal(true),
});

export const openNoteOutputSchema = createNoteOutputSchema;

export const noteToolInputSchemas = {
  create_note: createNoteInputSchema,
  append_to_current_note: appendNoteInputSchema,
  replace_current_note: replaceNoteInputSchema,
  search_notes: searchNotesInputSchema,
  read_note: readNoteInputSchema,
  read_notes: readNotesInputSchema,
  list_notes: listNotesInputSchema,
  set_note_pinned: setNotePinnedInputSchema,
  list_folders: emptyNoteToolInputSchema,
  list_tags: emptyNoteToolInputSchema,
  move_note: moveNoteInputSchema,
  delete_note: deleteNoteInputSchema,
  restore_note: restoreNoteInputSchema,
  add_tags: updateNoteTagsInputSchema,
  remove_tags: updateNoteTagsInputSchema,
  create_tag: createTagInputSchema,
  create_folder: createFolderInputSchema,
  rename_folder: renameFolderInputSchema,
  delete_folder: deleteFolderInputSchema,
  rename_tag: renameTagInputSchema,
  delete_tag: deleteTagInputSchema,
  open_note: openNoteInputSchema,
} as const;

export const NOTE_TOOL_NAMES = [
  "create_note",
  "append_to_current_note",
  "replace_current_note",
  "search_notes",
  "read_note",
  "read_notes",
  "list_notes",
  "set_note_pinned",
  "list_folders",
  "list_tags",
  "move_note",
  "delete_note",
  "restore_note",
  "add_tags",
  "remove_tags",
  "create_tag",
  "create_folder",
  "rename_folder",
  "delete_folder",
  "rename_tag",
  "delete_tag",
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
  read_notes: tool({
    description:
      "一次读取多篇指定 noteId 的笔记标题和正文（最多 8 篇），适合合并、比较或综合多篇笔记。会按篇数和总字符预算截断，truncated 为 true 表示该篇未返回全文。只在已有真实 noteId 时调用，不要编造 noteId；不确定目标时先调用 search_notes 或 list_notes。",
    inputSchema: readNotesInputSchema,
    outputSchema: readNotesOutputSchema,
  }),
  list_notes: tool({
    description:
      "按文件夹、标签、置顶状态或回收站列出笔记，不需要关键词。folder/tag 可使用名称或 id；不确定名称时先调用 list_folders 或 list_tags。默认只列出最近未删除的笔记，limit 默认 20。适合总结某个文件夹/标签、查看置顶笔记或浏览回收站。",
    inputSchema: listNotesInputSchema,
    outputSchema: listNotesOutputSchema,
  }),
  set_note_pinned: tool({
    description:
      "设置指定笔记是否置顶。isPinned 为 true 时置顶，为 false 时取消置顶。只有笔记所有者可以操作；仅在用户明确要求置顶或取消置顶某篇笔记时调用。",
    inputSchema: setNotePinnedInputSchema,
    outputSchema: setNotePinnedOutputSchema,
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
  create_folder: tool({
    description:
      "新建文件夹。名称在当前账号内大小写不敏感唯一；仅在用户明确要求创建文件夹时调用。",
    inputSchema: createFolderInputSchema,
    outputSchema: folderOutputSchema,
  }),
  rename_folder: tool({
    description:
      "重命名文件夹。folder 使用现有文件夹名称或 list_folders 返回的 id；默认文件夹不能重命名。仅在用户明确要求重命名某个文件夹时调用，不确定目标时先调用 list_folders。",
    inputSchema: renameFolderInputSchema,
    outputSchema: folderOutputSchema,
  }),
  delete_folder: tool({
    description:
      "删除文件夹，其中的笔记会自动移动到默认文件夹；默认文件夹不能删除。仅在用户明确要求删除某个文件夹时调用；不确定目标时先调用 list_folders 确认名称或 id。",
    inputSchema: deleteFolderInputSchema,
    outputSchema: deleteFolderOutputSchema,
  }),
  rename_tag: tool({
    description:
      "重命名标签。tag 使用现有标签名称或 list_tags 返回的 id；标签名在账号内大小写不敏感唯一。仅在用户明确要求重命名某个标签时调用，不确定目标时先调用 list_tags。",
    inputSchema: renameTagInputSchema,
    outputSchema: createTagOutputSchema,
  }),
  delete_tag: tool({
    description:
      "删除标签，并会从所有笔记中移除该标签。仅在用户明确要求删除某个标签时调用；不确定目标时先调用 list_tags 确认名称或 id，不要误删其他标签。",
    inputSchema: deleteTagInputSchema,
    outputSchema: deleteTagOutputSchema,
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
  | z.infer<typeof listNotesOutputSchema>
  | z.infer<typeof readNoteOutputSchema>
  | z.infer<typeof readNotesOutputSchema>
  | z.infer<typeof setNotePinnedOutputSchema>
  | z.infer<typeof folderListOutputSchema>
  | z.infer<typeof tagListOutputSchema>
  | z.infer<typeof moveNoteOutputSchema>
  | z.infer<typeof deleteNoteOutputSchema>
  | z.infer<typeof restoreNoteOutputSchema>
  | z.infer<typeof updateNoteTagsOutputSchema>
  | z.infer<typeof createTagOutputSchema>
  | z.infer<typeof folderOutputSchema>
  | z.infer<typeof deleteFolderOutputSchema>
  | z.infer<typeof deleteTagOutputSchema>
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
  read_notes: {
    label: "批量读取笔记",
    pending: "正在读取笔记…",
    errorFallback: "读取笔记失败",
    successLabel: (output) => {
      const count = Array.isArray(output?.notes) ? output.notes.length : 0;
      return `已读取 ${count} 篇笔记`;
    },
  },
  list_notes: {
    label: "列出笔记",
    pending: "正在列出笔记…",
    errorFallback: "列出笔记失败",
    successLabel: (output) => {
      const count = Array.isArray(output?.notes) ? output.notes.length : 0;
      return `找到 ${count} 篇笔记`;
    },
  },
  set_note_pinned: {
    label: "更新置顶状态",
    pending: "正在更新置顶状态…",
    errorFallback: "更新置顶状态失败",
    successLabel: (output) =>
      output?.isPinned === true ? "已置顶笔记" : "已取消置顶",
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
  create_folder: {
    label: "新建文件夹",
    pending: "正在创建文件夹…",
    errorFallback: "创建文件夹失败",
    successLabel: (output) =>
      typeof output?.name === "string"
        ? `已创建文件夹「${output.name}」`
        : "已创建文件夹",
  },
  rename_folder: {
    label: "重命名文件夹",
    pending: "正在重命名文件夹…",
    errorFallback: "重命名文件夹失败",
    successLabel: (output) =>
      typeof output?.name === "string"
        ? `已重命名为「${output.name}」`
        : "已重命名文件夹",
  },
  delete_folder: {
    label: "删除文件夹",
    pending: "正在删除文件夹…",
    errorFallback: "删除文件夹失败",
    successLabel: (output) =>
      typeof output?.name === "string"
        ? `已删除文件夹「${output.name}」`
        : "已删除文件夹",
  },
  rename_tag: {
    label: "重命名标签",
    pending: "正在重命名标签…",
    errorFallback: "重命名标签失败",
    successLabel: (output) =>
      typeof output?.name === "string"
        ? `已重命名为「${output.name}」`
        : "已重命名标签",
  },
  delete_tag: {
    label: "删除标签",
    pending: "正在删除标签…",
    errorFallback: "删除标签失败",
    successLabel: (output) =>
      typeof output?.name === "string"
        ? `已删除标签「${output.name}」`
        : "已删除标签",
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
    read_notes: noteToolDefinitions.read_notes,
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
    read_notes: noteToolDefinitions.read_notes,
    list_notes: noteToolDefinitions.list_notes,
    set_note_pinned: noteToolDefinitions.set_note_pinned,
    list_folders: noteToolDefinitions.list_folders,
    list_tags: noteToolDefinitions.list_tags,
    move_note: noteToolDefinitions.move_note,
    delete_note: noteToolDefinitions.delete_note,
    restore_note: noteToolDefinitions.restore_note,
    add_tags: noteToolDefinitions.add_tags,
    remove_tags: noteToolDefinitions.remove_tags,
    create_tag: noteToolDefinitions.create_tag,
    create_folder: noteToolDefinitions.create_folder,
    rename_folder: noteToolDefinitions.rename_folder,
    delete_folder: noteToolDefinitions.delete_folder,
    rename_tag: noteToolDefinitions.rename_tag,
    delete_tag: noteToolDefinitions.delete_tag,
    open_note: noteToolDefinitions.open_note,
  };
  if (options.canEditCurrentNote) {
    tools.append_to_current_note =
      noteToolDefinitions.append_to_current_note;
    tools.replace_current_note = noteToolDefinitions.replace_current_note;
  }
  return tools;
}
