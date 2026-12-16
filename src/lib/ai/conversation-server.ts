import { and, asc, desc, eq } from "drizzle-orm";
import { aiConversations, aiMessages, type StoredAiImage } from "@/db/schema";
import type { SaveAiConversationInput } from "@/lib/ai/conversation-schema";
import { ownedImageKeyFromUrl } from "@/lib/ai/image-parts";
import type {
  AiAttachment,
  AiConversationSnapshot,
  AiConversationSummary,
  AiImageAttachment,
} from "@/lib/ai/types";
import type { FibernoteUIMessage } from "@/lib/ai/note-tools";
import { db } from "@/lib/db";
import {
  deleteImageObjects,
  isOwnedImageKey,
  signImageUrl,
} from "@/lib/storage";

export class AiConversationError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
  ) {
    super(code);
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function imageKeyFromPart(part: unknown, userId: string) {
  if (!isRecord(part)) return null;
  if (
    part.type !== "file" ||
    typeof part.mediaType !== "string" ||
    !part.mediaType.startsWith("image/") ||
    typeof part.url !== "string"
  ) {
    return null;
  }
  return ownedImageKeyFromUrl(part.url, userId);
}

function partImageMediaType(value: unknown): StoredAiImage["mediaType"] {
  return value === "image/jpeg" || value === "image/webp"
    ? value
    : "image/png";
}

function normalizeStoredImages(
  userId: string,
  images: StoredAiImage[],
  parts: Record<string, unknown>[],
  messageId: string,
): StoredAiImage[] {
  const seen = new Set<string>();
  const result: StoredAiImage[] = [];

  const add = (image: StoredAiImage) => {
    if (!isOwnedImageKey(userId, image.key) || seen.has(image.key)) return;
    seen.add(image.key);
    result.push({
      id: image.id,
      name: image.name,
      key: image.key,
      mediaType: image.mediaType,
      size: image.size,
    });
  };

  for (const image of images) add(image);

  // Also record S3 images referenced only by message file parts so cleanup
  // still knows about them if the thumbnail map was missing.
  parts.forEach((part, index) => {
    const key = imageKeyFromPart(part, userId);
    if (!key || seen.has(key)) return;
    add({
      id: `${messageId}-part-${index}`,
      name:
        typeof part.filename === "string" && part.filename.trim()
          ? part.filename
          : "image",
      key,
      mediaType: partImageMediaType(part.mediaType),
      size: 0,
    });
  });

  return result;
}

export function conversationTitleFromMessages(
  messages: SaveAiConversationInput["messages"],
) {
  const firstUser = messages.find((message) => message.role === "user");
  if (!firstUser) return "未命名会话";

  const text = firstUser.parts
    .filter(
      (part) => part.type === "text" && typeof part.text === "string",
    )
    .map((part) => part.text as string)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
  if (!text) return "未命名会话";
  return text.length > 40 ? `${text.slice(0, 40)}…` : text;
}

function toSummary(
  conversation: typeof aiConversations.$inferSelect,
): AiConversationSummary {
  return {
    id: conversation.id,
    title: conversation.title.trim() || "未命名会话",
    createdAt: conversation.createdAt.toISOString(),
    updatedAt: conversation.updatedAt.toISOString(),
  };
}

async function signImageKeys(userId: string, keys: string[]) {
  const uniqueKeys = Array.from(new Set(keys)).filter((key) =>
    isOwnedImageKey(userId, key),
  );
  const pairs = await Promise.all(
    uniqueKeys.map(async (key) => {
      try {
        return [key, await signImageUrl(key)] as const;
      } catch (error) {
        console.error("AI image signing failed:", key, error);
        return null;
      }
    }),
  );
  const signed = new Map<string, string>();
  for (const pair of pairs) {
    if (pair) signed.set(pair[0], pair[1]);
  }
  return signed;
}

function hydrateParts(
  parts: Record<string, unknown>[],
  userId: string,
  signedUrls: Map<string, string>,
) {
  return parts.map((part) => {
    if (
      part.type !== "file" ||
      typeof part.mediaType !== "string" ||
      !part.mediaType.startsWith("image/") ||
      typeof part.url !== "string"
    ) {
      return part;
    }
    const key = ownedImageKeyFromUrl(part.url, userId);
    const url = key ? signedUrls.get(key) : null;
    return url ? { ...part, url } : part;
  });
}

function messageRows(
  userId: string,
  conversationId: string,
  input: SaveAiConversationInput,
) {
  return input.messages.map((message, seq) => ({
    id: crypto.randomUUID(),
    conversationId,
    messageId: message.id,
    seq,
    role: message.role,
    parts: message.parts,
    attachments: input.messageAttachments[message.id] ?? [],
    notes: input.messageNotes[message.id] ?? [],
    images: normalizeStoredImages(
      userId,
      input.messageImages[message.id] ?? [],
      message.parts,
      message.id,
    ),
  }));
}

export async function listAiConversations(
  userId: string,
): Promise<AiConversationSummary[]> {
  const rows = await db
    .select()
    .from(aiConversations)
    .where(eq(aiConversations.userId, userId))
    .orderBy(desc(aiConversations.updatedAt), desc(aiConversations.createdAt));
  return rows.map(toSummary);
}

export async function getAiConversation(
  userId: string,
  conversationId: string,
): Promise<AiConversationSnapshot | null> {
  const [conversation] = await db
    .select()
    .from(aiConversations)
    .where(
      and(
        eq(aiConversations.id, conversationId),
        eq(aiConversations.userId, userId),
      ),
    )
    .limit(1);
  if (!conversation) return null;

  const rows = await db
    .select()
    .from(aiMessages)
    .where(eq(aiMessages.conversationId, conversation.id))
    .orderBy(asc(aiMessages.seq));

  const keys: string[] = [];
  for (const row of rows) {
    const images = Array.isArray(row.images) ? row.images : [];
    for (const image of images) {
      if (isRecord(image) && typeof image.key === "string") keys.push(image.key);
    }
    for (const part of row.parts) {
      const key = imageKeyFromPart(part, userId);
      if (key) keys.push(key);
    }
  }
  const signedUrls = await signImageKeys(userId, keys);

  const messageAttachments: Record<string, AiAttachment[]> = {};
  const messageImages: Record<string, AiImageAttachment[]> = {};
  const messageNotes: Record<
    string,
    { id: string; title: string }[]
  > = {};
  const messages: FibernoteUIMessage[] = [];

  for (const row of rows) {
    messages.push({
      id: row.messageId,
      role: row.role as FibernoteUIMessage["role"],
      parts: hydrateParts(row.parts, userId, signedUrls),
    } as FibernoteUIMessage);

    const attachments = Array.isArray(row.attachments)
      ? (row.attachments as AiAttachment[])
      : [];
    if (attachments.length > 0) {
      messageAttachments[row.messageId] = attachments;
    }

    const notes = Array.isArray(row.notes) ? row.notes : [];
    if (notes.length > 0) {
      messageNotes[row.messageId] = notes;
    }

    const images: AiImageAttachment[] = [];
    const storedImages = Array.isArray(row.images) ? row.images : [];
    for (const image of storedImages) {
      if (!isOwnedImageKey(userId, image.key)) continue;
      const url = signedUrls.get(image.key);
      if (!url) continue;
      images.push({
        id: image.id,
        name: image.name,
        key: image.key,
        url,
        mediaType: image.mediaType,
        size: image.size,
      });
    }
    if (images.length > 0) {
      messageImages[row.messageId] = images;
    }
  }

  const summary = toSummary(conversation);
  return {
    ...summary,
    messages,
    messageAttachments,
    messageImages,
    messageNotes,
  };
}

export async function createAiConversation(
  userId: string,
  input: SaveAiConversationInput,
) {
  const now = new Date();
  const conversation = await db.transaction(async (tx) => {
    const [created] = await tx
      .insert(aiConversations)
      .values({
        id: crypto.randomUUID(),
        userId,
        title: conversationTitleFromMessages(input.messages),
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    if (input.messages.length > 0) {
      await tx
        .insert(aiMessages)
        .values(messageRows(userId, created.id, input));
    }
    return created;
  });
  return toSummary(conversation);
}

export async function saveAiConversation(
  userId: string,
  conversationId: string,
  input: SaveAiConversationInput,
) {
  const now = new Date();
  const conversation = await db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(aiConversations)
      .where(
        and(
          eq(aiConversations.id, conversationId),
          eq(aiConversations.userId, userId),
        ),
      )
      .limit(1);
    if (!existing) {
      throw new AiConversationError("conversation_not_found", 404);
    }

    const [updated] = await tx
      .update(aiConversations)
      .set({
        title: conversationTitleFromMessages(input.messages),
        updatedAt: now,
      })
      .where(eq(aiConversations.id, conversationId))
      .returning();

    await tx
      .delete(aiMessages)
      .where(eq(aiMessages.conversationId, conversationId));

    if (input.messages.length > 0) {
      await tx
        .insert(aiMessages)
        .values(messageRows(userId, conversationId, input));
    }
    return updated;
  });
  return toSummary(conversation);
}

export async function clearAiConversations(userId: string) {
  const rows = await db
    .select({ parts: aiMessages.parts, images: aiMessages.images })
    .from(aiMessages)
    .innerJoin(
      aiConversations,
      eq(aiConversations.id, aiMessages.conversationId),
    )
    .where(eq(aiConversations.userId, userId));

  const keys = new Set<string>();
  for (const row of rows) {
    const images = Array.isArray(row.images) ? row.images : [];
    for (const image of images) {
      if (isRecord(image) && typeof image.key === "string") {
        keys.add(image.key);
      }
    }
    for (const part of row.parts) {
      const key = imageKeyFromPart(part, userId);
      if (key) keys.add(key);
    }
  }

  await db
    .delete(aiConversations)
    .where(eq(aiConversations.userId, userId));
  await deleteImageObjects(Array.from(keys));
}

export async function deleteAiConversation(
  userId: string,
  conversationId: string,
) {
  const [conversation] = await db
    .select({ id: aiConversations.id })
    .from(aiConversations)
    .where(
      and(
        eq(aiConversations.id, conversationId),
        eq(aiConversations.userId, userId),
      ),
    )
    .limit(1);
  if (!conversation) return;

  const rows = await db
    .select()
    .from(aiMessages)
    .where(eq(aiMessages.conversationId, conversationId));
  const keys = new Set<string>();
  for (const row of rows) {
    const images = Array.isArray(row.images) ? row.images : [];
    for (const image of images) {
      if (isRecord(image) && typeof image.key === "string") keys.add(image.key);
    }
    for (const part of row.parts) {
      const key = imageKeyFromPart(part, userId);
      if (key) keys.add(key);
    }
  }

  await db
    .delete(aiConversations)
    .where(
      and(
        eq(aiConversations.id, conversationId),
        eq(aiConversations.userId, userId),
      ),
    );
  await deleteImageObjects(Array.from(keys));
}
