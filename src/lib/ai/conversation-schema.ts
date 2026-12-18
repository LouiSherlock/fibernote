import { z } from "zod";
import {
  MAX_ATTACHMENT_CHARS,
  MAX_ATTACHMENTS,
} from "@/lib/ai/attachment-utils";
import { MAX_IMAGES, MAX_IMAGE_BYTES } from "@/lib/ai/image-utils";
import { MAX_ATTACHED_NOTES } from "@/lib/ai/types";

export const noteReferenceSchema = z.object({
  id: z.string().uuid(),
  title: z.string().max(500),
});

export const attachmentSchema = z.object({
  id: z.string().min(1).max(200),
  name: z.string().min(1).max(500),
  content: z.string().max(MAX_ATTACHMENT_CHARS + 200),
  chars: z.number().int().min(0).max(1_000_000),
  truncated: z.boolean(),
});

export const imageSchema = z.object({
  id: z.string().min(1).max(200),
  name: z.string().min(1).max(500),
  key: z.string().min(1).max(500),
  mediaType: z.enum(["image/png", "image/jpeg", "image/webp"]),
  size: z.number().int().min(0).max(MAX_IMAGE_BYTES),
});

export const saveAiConversationSchema = z.object({
  messages: z
    .array(
      z.object({
        id: z.string().min(1).max(200),
        role: z.enum(["user", "assistant"]),
        parts: z.array(z.record(z.string(), z.unknown())).max(400),
      }),
    )
    .max(100)
    .refine(
      (messages) =>
        new Set(messages.map((message) => message.id)).size === messages.length,
      { message: "Duplicate message id." },
    ),
  messageAttachments: z
    .record(z.string(), z.array(attachmentSchema).max(MAX_ATTACHMENTS))
    .default({}),
  messageImages: z
    .record(z.string(), z.array(imageSchema).max(MAX_IMAGES))
    .default({}),
  messageNotes: z
    .record(z.string(), z.array(noteReferenceSchema).max(MAX_ATTACHED_NOTES))
    .default({}),
});

export type SaveAiConversationInput = z.infer<typeof saveAiConversationSchema>;
