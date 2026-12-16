import {
  convertToModelMessages,
  stepCountIs,
  type ModelMessage,
  type ToolSet,
  type UIMessage,
} from "ai";
import { z } from "zod";
import {
  MAX_ATTACHMENT_CHARS,
  MAX_ATTACHMENTS,
} from "@/lib/ai/attachment-utils";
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
  buildToolAvailabilityInstruction,
  noteAssistantSystemPrompt,
} from "@/lib/ai/prompts";

const attachmentSchema = z.object({
  name: z.string().min(1).max(200),
  content: z.string().min(1).max(MAX_ATTACHMENT_CHARS + 200),
});

const chatRequestSchema = z.object({
  attachedNoteIds: z
    .array(z.string().uuid())
    .max(MAX_ATTACHED_NOTES)
    .transform((ids) => Array.from(new Set(ids)))
    .optional(),
  folderId: z.string().uuid().optional(),
  attachments: z.array(attachmentSchema).max(MAX_ATTACHMENTS).optional(),
  model: z.string().max(200).optional(),
  mode: z.enum(["ask", "edit"]).optional(),
  messages: z.array(z.unknown()).min(1).max(40),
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
  attachedNoteIds?: string[];
  attachments?: AiChatRequest["attachments"];
  model: string;
  mode?: AiChatRequest["mode"];
  signal?: AbortSignal;
  tools?: ToolSet;
  folders?: { name: string; isDefault: boolean }[];
  activeFolder?: { name: string; isDefault: boolean } | null;
  canEditAttachedNote?: boolean;
}) {
  const attachedNotesContext = buildAttachedNotesContext(input.attachedNoteIds);
  const folderContext = buildFolderContext(input.folders ?? []);
  const activeFolderContext = buildActiveFolderContext(input.activeFolder);
  const attachmentContext = buildAttachmentContext(input.attachments);
  const modeInstruction = buildModeInstruction(input.mode);
  const toolAvailabilityInstruction =
    input.mode !== "ask" &&
    buildToolAvailabilityInstruction(input.canEditAttachedNote ?? false);
  const imageContext = buildImageInstruction(lastUserImageCount(input.messages));
  const history = await convertToModelMessages(input.messages);
  const messages: ModelMessage[] = [
    { role: "system", content: noteAssistantSystemPrompt },
    ...(modeInstruction
      ? [{ role: "system" as const, content: modeInstruction }]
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
    timeoutMs: 60_000,
    signal: input.signal,
    ...(input.tools ? { tools: input.tools } : {}),
    ...(input.tools ? { stopWhen: stepCountIs(3) } : {}),
  });
}
