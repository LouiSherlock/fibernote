import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { aiConversations, aiMessages, type StoredAiImage } from "@/db/schema";
import type { SaveAiConversationInput } from "@/lib/ai/conversation-schema";
import { ownedImageKeyFromUrl } from "@/lib/ai/image-parts";
import type {
  AiAttachment,
  AiConversationSnapshot,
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

export async function getCurrentAiConversation(
  userId: string,
  noteId: string,
): Promise<AiConversationSnapshot | null> {
  const [conversation] = await db
    .select()
    .from(aiConversations)
    .where(
      and(
        eq(aiConversations.noteId, noteId),
        eq(aiConversations.userId, userId),
      ),
    )
    .orderBy(desc(aiConversations.updatedAt), desc(aiConversations.createdAt))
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

  return {
    id: conversation.id,
    noteId: conversation.noteId,
    createdAt: conversation.createdAt.toISOString(),
    updatedAt: conversation.updatedAt.toISOString(),
    messages,
    messageAttachments,
    messageImages,
  };
}

export async function saveCurrentAiConversation(
  userId: string,
  noteId: string,
  input: SaveAiConversationInput,
) {
  const now = new Date();

  const conversationId = await db.transaction(async (tx) => {
    let target: { id: string } | undefined;

    if (input.conversationId) {
      [target] = await tx
        .select({ id: aiConversations.id })
        .from(aiConversations)
        .where(
          and(
            eq(aiConversations.id, input.conversationId),
            eq(aiConversations.noteId, noteId),
            eq(aiConversations.userId, userId),
          ),
        )
        .limit(1);
      if (!target) {
        throw new AiConversationError("conversation_not_found", 404);
      }
    } else {
      // The current product keeps one session per note/user. Reusing the
      // latest row also keeps the schema ready for multiple sessions later.
      [target] = await tx
        .select({ id: aiConversations.id })
        .from(aiConversations)
        .where(
          and(
            eq(aiConversations.noteId, noteId),
            eq(aiConversations.userId, userId),
          ),
        )
        .orderBy(desc(aiConversations.updatedAt), desc(aiConversations.createdAt))
        .limit(1);
    }

    if (!target) {
      target = { id: crypto.randomUUID() };
      await tx.insert(aiConversations).values({
        id: target.id,
        noteId,
        userId,
        createdAt: now,
        updatedAt: now,
      });
    } else {
      await tx
        .update(aiConversations)
        .set({ updatedAt: now })
        .where(eq(aiConversations.id, target.id));
    }

    await tx
      .delete(aiMessages)
      .where(eq(aiMessages.conversationId, target.id));

    if (input.messages.length > 0) {
      const rows = input.messages.map((message, seq) => {
        const attachments = input.messageAttachments[message.id] ?? [];
        const images = normalizeStoredImages(
          userId,
          input.messageImages[message.id] ?? [],
          message.parts,
          message.id,
        );
        return {
          id: crypto.randomUUID(),
          conversationId: target.id,
          messageId: message.id,
          seq,
          role: message.role,
          parts: message.parts,
          attachments,
          images,
        };
      });
      await tx.insert(aiMessages).values(rows);
    }

    return target.id;
  });

  return {
    id: conversationId,
    noteId,
    updatedAt: now.toISOString(),
  };
}

async function imageKeysForConversations(
  conversations: { id: string; userId: string }[],
) {
  if (conversations.length === 0) return [];
  const ids = conversations.map((conversation) => conversation.id);
  const owners = new Map(
    conversations.map((conversation) => [conversation.id, conversation.userId]),
  );
  const rows = await db
    .select({ row: aiMessages, conversationId: aiMessages.conversationId })
    .from(aiMessages)
    .where(inArray(aiMessages.conversationId, ids));

  const keys = new Set<string>();
  for (const { row, conversationId } of rows) {
    const userId = owners.get(conversationId) ?? "";
    const images = Array.isArray(row.images) ? row.images : [];
    for (const image of images) {
      if (isRecord(image) && typeof image.key === "string") keys.add(image.key);
    }
    for (const part of row.parts) {
      const key = imageKeyFromPart(part, userId);
      if (key) keys.add(key);
    }
  }
  return Array.from(keys);
}

export async function deleteCurrentAiConversations(
  userId: string,
  noteId: string,
) {
  const conversations = await db
    .select({ id: aiConversations.id, userId: aiConversations.userId })
    .from(aiConversations)
    .where(
      and(
        eq(aiConversations.noteId, noteId),
        eq(aiConversations.userId, userId),
      ),
    );
  if (conversations.length === 0) return;

  const keys = await imageKeysForConversations(conversations);
  await db
    .delete(aiConversations)
    .where(
      and(
        eq(aiConversations.noteId, noteId),
        eq(aiConversations.userId, userId),
      ),
    );
  await deleteImageObjects(keys);
}

/** Collects S3 keys before notes are purged so their conversations cascade cleanly. */
export async function collectImageKeysForNotes(noteIds: string[]) {
  if (noteIds.length === 0) return [];
  const conversations = await db
    .select({ id: aiConversations.id, userId: aiConversations.userId })
    .from(aiConversations)
    .where(inArray(aiConversations.noteId, noteIds));
  return imageKeysForConversations(conversations);
}
