import {
  convertToModelMessages,
  type ModelMessage,
  type ToolSet,
  type UIMessage,
} from "ai";
import { selectModelContextWindow } from "@/lib/ai/conversation-context";
import { z } from "zod";
import {
  MAX_ATTACHMENT_CHARS,
  MAX_ATTACHMENTS,
} from "@/lib/ai/attachment-utils";
import { MAX_IMAGES } from "@/lib/ai/image-utils";
import {
  attachmentSchema as persistedAttachmentSchema,
  imageSchema as persistedImageSchema,
} from "@/lib/ai/conversation-schema";
import { AiError } from "@/lib/ai/errors";
import { lastUserImageCount } from "@/lib/ai/image-parts";
import { streamChatCompletion } from "@/lib/ai/client";
import { MAX_ATTACHED_NOTES } from "@/lib/ai/types";
import {
  buildActiveFolderContext,
  buildAttachedNotesContext,
  buildAttachmentContext,
  buildFolderContext,
  buildImageInstruction,
  buildModeInstruction,
  buildNoToolsInstruction,
  buildToolAvailabilityInstruction,
  noteAssistantSystemPrompt,
} from "@/lib/ai/prompts";

const attachmentSchema = z.object({
  name: z.string().min(1).max(200),
  content: z.string().min(1).max(MAX_ATTACHMENT_CHARS + 200),
});

const attachedNoteSchema = z.object({
  id: z.string().uuid(),
  title: z.string().trim().max(500),
});

const chatRequestSchema = z.object({
  conversationId: z.string().uuid(),
  assistantMessageId: z.string().uuid(),
  attachedNotes: z
    .array(attachedNoteSchema)
    .max(MAX_ATTACHED_NOTES)
    .transform((notes) => {
      const seen = new Set<string>();
      return notes.filter((note) => {
        if (seen.has(note.id)) return false;
        seen.add(note.id);
        return true;
      });
    })
    .optional(),
  folderId: z.string().uuid().optional(),
  attachments: z.array(attachmentSchema).max(MAX_ATTACHMENTS).optional(),
  messageAttachments: z
    .array(persistedAttachmentSchema)
    .max(MAX_ATTACHMENTS)
    .optional(),
  messageImages: z.array(persistedImageSchema).max(MAX_IMAGES).optional(),
  model: z.string().max(200).optional(),
  mode: z.enum(["ask", "edit"]).optional(),
  messages: z.array(z.unknown()).min(1).max(200),
});

export type AiChatRequest = z.infer<typeof chatRequestSchema>;

export function parseAiChatRequest(body: unknown): AiChatRequest {
  const parsed = chatRequestSchema.safeParse(body);
  if (!parsed.success) {
    throw new AiError("invalid-request", "对话内容无效。");
  }
  return parsed.data;
}

export async function streamAssistantReply(input: {
  messages: UIMessage[];
  attachedNotes?: { id: string; title: string }[];
  attachments?: AiChatRequest["attachments"];
  model: string;
  mode?: AiChatRequest["mode"];
  signal?: AbortSignal;
  tools?: ToolSet;
  folders?: { name: string; isDefault: boolean }[];
  activeFolder?: { name: string; isDefault: boolean } | null;
  canEditAttachedNote?: boolean;
}) {
  const attachedNotesContext = buildAttachedNotesContext(input.attachedNotes);
  const folderContext = buildFolderContext(input.folders ?? []);
  const activeFolderContext = buildActiveFolderContext(input.activeFolder);
  const attachmentContext = buildAttachmentContext(input.attachments);
  const modeInstruction = buildModeInstruction(input.mode);
  const noToolsInstruction = input.tools ? "" : buildNoToolsInstruction();
  const toolAvailabilityInstruction =
    input.mode !== "ask" &&
    buildToolAvailabilityInstruction(input.canEditAttachedNote ?? false);
  const imageContext = buildImageInstruction(lastUserImageCount(input.messages));
  // Long conversations keep their full stored history, while only the latest
  // window (on user boundaries) is sent to the model to stay within limits.
  const history = selectModelContextWindow(
    await convertToModelMessages(input.messages, {
      ignoreIncompleteToolCalls: true,
    }),
  );
  const messages: ModelMessage[] = [
    { role: "system", content: noteAssistantSystemPrompt },
    ...(modeInstruction
      ? [{ role: "system" as const, content: modeInstruction }]
      : []),
    ...(noToolsInstruction
      ? [{ role: "system" as const, content: noToolsInstruction }]
      : []),
    ...(toolAvailabilityInstruction
      ? [{ role: "system" as const, content: toolAvailabilityInstruction }]
      : []),
    ...(imageContext
      ? [{ role: "system" as const, content: imageContext }]
      : []),
    ...(attachmentContext
      ? [{ role: "system" as const, content: attachmentContext }]
      : []),
    ...(folderContext
      ? [{ role: "system" as const, content: folderContext }]
      : []),
    ...(activeFolderContext
      ? [{ role: "system" as const, content: activeFolderContext }]
      : []),
    ...(attachedNotesContext
      ? [{ role: "system" as const, content: attachedNotesContext }]
      : []),
    ...history,
  ];

  return streamChatCompletion(input.model, messages, {
    // Leave headroom under route maxDuration (60s) for DB writes in onEnd.
    timeoutMs: 45_000,
    signal: input.signal,
    ...(input.tools ? { tools: input.tools } : {}),
  });
}
