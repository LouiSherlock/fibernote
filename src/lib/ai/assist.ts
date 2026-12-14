import {
  convertToModelMessages,
  stepCountIs,
  type ModelMessage,
  type ToolSet,
  type UIMessage,
} from "ai";
import { z } from "zod";
import { AiError } from "@/lib/ai/errors";
import { streamChatCompletion } from "@/lib/ai/client";
import {
  buildFolderContext,
  buildModeInstruction,
  buildNoteContext,
  noteAssistantSystemPrompt,
} from "@/lib/ai/prompts";

const noteSchema = z.object({
  title: z.string().max(500),
  content: z.string().max(1_000_000),
});

const chatRequestSchema = z.object({
  noteId: z.string().uuid().optional(),
  folderId: z.string().uuid().optional(),
  note: noteSchema.optional(),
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
  note?: AiChatRequest["note"];
  model: string;
  mode?: AiChatRequest["mode"];
  signal?: AbortSignal;
  tools?: ToolSet;
  folders?: { name: string; isDefault: boolean }[];
}) {
  const noteContext = buildNoteContext(input.note);
  const folderContext = buildFolderContext(input.folders ?? []);
  const modeInstruction = buildModeInstruction(input.mode);
  const history = await convertToModelMessages(input.messages);
  const messages: ModelMessage[] = [
    { role: "system", content: noteAssistantSystemPrompt },
    ...(modeInstruction
      ? [{ role: "system" as const, content: modeInstruction }]
      : []),
    ...(folderContext
      ? [{ role: "system" as const, content: folderContext }]
      : []),
    ...(noteContext ? [{ role: "system" as const, content: noteContext }] : []),
    ...history,
  ];

  return streamChatCompletion(input.model, messages, {
    timeoutMs: 60_000,
    signal: input.signal,
    ...(input.tools ? { tools: input.tools } : {}),
    ...(input.tools ? { stopWhen: stepCountIs(3) } : {}),
  });
}
