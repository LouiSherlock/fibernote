import { tool } from "ai";
import { z } from "zod";
import {
  deriveNoteTitle,
  resolveCreateFolder,
} from "@/lib/ai/note-tool-utils";
import type { NoteAccess } from "@/lib/note-access";
import type { Folder } from "@/lib/workspace-types";

const MAX_TOOL_CONTENT = 100_000;

interface CreateNoteToolsInput {
  access: NoteAccess | null;
  folders: Folder[];
  /** Folder currently open in the workspace; new notes default here. */
  activeFolderId?: string | null;
  /** Latest user message text, used to confirm the user named a folder. */
  userText?: string;
}

/**
 * Tools the model uses to prepare note content. They never touch the database:
 * the client applies append/replace to the editor draft, and creates new notes
 * through the existing notes API. This keeps unsaved edits and undo behavior in
 * the user's hands.
 */
export function createNoteTools({
  access,
  folders,
  activeFolderId,
  userText,
}: CreateNoteToolsInput) {
  return {
    append_to_current_note: tool({
      description:
        "准备一段 Markdown 正文，追加到当前笔记末尾。仅在用户明确要求续写、补充或添加内容时调用。内容会先进入笔记草稿，不会自动保存。",
      inputSchema: z.object({
        content: z.string().min(1).max(MAX_TOOL_CONTENT),
      }),
      execute: async ({ content }) => {
        if (!access) {
          return {
            ok: false,
            action: "append" as const,
            error: "当前没有打开可写入的笔记。",
          };
        }
        if (access.role === "viewer") {
          return {
            ok: false,
            action: "append" as const,
            error: "这是只读笔记，无法写入。",
          };
        }

        return {
          ok: true,
          action: "append" as const,
          content,
          noteId: access.note.id,
        };
      },
    }),

    replace_current_note: tool({
      description:
        "准备一段新的 Markdown 正文，用来替换当前笔记的全部正文。仅在用户明确要求重写、改写整篇笔记或替换全文时调用。内容会进入笔记草稿，不会自动保存，原有正文在用户保存前仍可撤销。",
      inputSchema: z.object({
        content: z.string().min(1).max(MAX_TOOL_CONTENT),
      }),
      execute: async ({ content }) => {
        if (!access) {
          return {
            ok: false,
            action: "replace" as const,
            error: "当前没有打开可写入的笔记。",
          };
        }
        if (access.role === "viewer") {
          return {
            ok: false,
            action: "replace" as const,
            error: "这是只读笔记，无法写入。",
          };
        }

        return {
          ok: true,
          action: "replace" as const,
          content,
          noteId: access.note.id,
        };
      },
    }),

    create_note: tool({
      description:
        "准备一篇新笔记的正文。默认放在用户当前所在文件夹；只有用户明确要求换到其他文件夹时才传 folder。标题留空时取正文的一级标题。仅在用户要求新建笔记或单独写一篇内容时调用，一次回复最多调用一次。回答完成后应用会自动在当前用户空间创建该笔记。",
      inputSchema: z.object({
        content: z.string().min(1).max(MAX_TOOL_CONTENT),
        title: z.string().max(500).optional(),
        folder: z.string().max(100).optional(),
      }),
      execute: async ({ content, title, folder }) => {
        const targetFolder = resolveCreateFolder(
          folders,
          folder,
          activeFolderId,
          access?.note.folderId,
          userText,
        );

        return {
          ok: true,
          action: "create" as const,
          content,
          title: deriveNoteTitle(content, title),
          folderId: targetFolder?.id,
        };
      },
    }),
  };
}
