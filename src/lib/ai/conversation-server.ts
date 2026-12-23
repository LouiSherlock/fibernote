import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { aiConversations, aiMessages, type StoredAiImage } from "@/db/schema";
import type { SaveAiConversationInput } from "@/lib/ai/conversation-schema";
import type { AiAssistantMessageStatus } from "@/lib/ai/conversation-persistence";
import { ownedImageKeyFromUrl } from "@/lib/ai/image-parts";
import type {
  AiAttachment,
  AiAttachedNote,
  AiConversationImageRecord,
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

function isUniqueViolation(error: unknown) {
  if (!isRecord(error)) return false;
  const cause = isRecord(error.cause) ? error.cause : null;
  return error.code === "23505" || cause?.code === "23505";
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

  return conversationTitleFromParts(firstUser.parts);
}

function conversationTitleFromParts(parts: readonly unknown[]) {
  const text = parts
    .filter(
      (part): part is Record<string, unknown> =>
        isRecord(part) && part.type === "text" && typeof part.text === "string",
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

function partsRecord(parts: unknown[]) {
  return parts as Record<string, unknown>[];
}

export async function beginAiChatTurn(input: {
  userId: string;
  conversationId: string;
  assistantMessageId: string;
  userMessage?: FibernoteUIMessage;
  assistantMessage?: FibernoteUIMessage;
  attachments?: AiAttachment[];
  images?: AiConversationImageRecord[];
  notes?: AiAttachedNote[];
}) {
  const now = new Date();
  try {
    await db.transaction(async (tx) => {
    let [conversation] = await tx
      .select()
      .from(aiConversations)
      .where(
        and(
          eq(aiConversations.id, input.conversationId),
          eq(aiConversations.userId, input.userId),
        ),
      )
      .for("update")
      .limit(1);

    if (!conversation) {
      const title = input.userMessage
        ? conversationTitleFromParts(input.userMessage.parts)
        : "未命名会话";
      await tx
        .insert(aiConversations)
        .values({
          id: input.conversationId,
          userId: input.userId,
          title,
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoNothing();
      [conversation] = await tx
        .select()
        .from(aiConversations)
        .where(
          and(
            eq(aiConversations.id, input.conversationId),
            eq(aiConversations.userId, input.userId),
          ),
        )
        .for("update")
        .limit(1);
    }

    if (!conversation) {
      throw new AiConversationError("conversation_not_found", 404);
    }

    const [lastMessage] = await tx
      .select({ seq: aiMessages.seq })
      .from(aiMessages)
      .where(eq(aiMessages.conversationId, input.conversationId))
      .orderBy(desc(aiMessages.seq))
      .limit(1);
    const nextSeq = (lastMessage?.seq ?? -1) + 1;
    let userSeq: number | null = null;

    if (input.userMessage) {
      const [existingUser] = await tx
        .select()
        .from(aiMessages)
        .where(
          and(
            eq(aiMessages.conversationId, input.conversationId),
            eq(aiMessages.messageId, input.userMessage.id),
          ),
        )
        .limit(1);
      if (existingUser && existingUser.seq < nextSeq - 2) {
        throw new AiConversationError("message_id_conflict", 409);
      }
      const userParts = partsRecord(input.userMessage.parts);
      const userImages = normalizeStoredImages(
        input.userId,
        input.images ?? [],
        userParts,
        input.userMessage.id,
      );
      if (existingUser && existingUser.role !== "user") {
        throw new AiConversationError("message_id_conflict", 409);
      }

      if (existingUser) {
        userSeq = existingUser.seq;
        await tx
          .update(aiMessages)
          .set({
            parts: userParts,
            attachments: input.attachments ?? [],
            images: userImages,
            notes: input.notes ?? [],
            status: "completed",
          })
          .where(eq(aiMessages.id, existingUser.id));
      } else {
        userSeq = nextSeq;
        await tx.insert(aiMessages).values({
          id: crypto.randomUUID(),
          conversationId: input.conversationId,
          messageId: input.userMessage.id,
          seq: userSeq,
          role: "user",
          parts: userParts,
          attachments: input.attachments ?? [],
          images: userImages,
          notes: input.notes ?? [],
          status: "completed",
        });
      }
    }

    if (input.assistantMessage) {
      if (input.assistantMessage.id !== input.assistantMessageId) {
        throw new AiConversationError("invalid_assistant_message", 400);
      }
      const [assistant] = await tx
        .select()
        .from(aiMessages)
        .where(
          and(
            eq(aiMessages.conversationId, input.conversationId),
            eq(aiMessages.messageId, input.assistantMessageId),
          ),
        )
        .limit(1);
      if (!assistant || assistant.role !== "assistant") {
        throw new AiConversationError("assistant_message_not_found", 404);
      }
      if (assistant.seq !== lastMessage?.seq) {
        throw new AiConversationError("message_id_conflict", 409);
      }
      // A row stuck in "streaming" well past maxDuration means the platform
      // killed the function before onEnd could persist; allow takeover.
      const isStaleStreaming =
        assistant.status === "streaming" &&
        now.getTime() - assistant.createdAt.getTime() > 90_000;
      if (
        !isStaleStreaming &&
        assistant.status !== "waiting_for_tool" &&
        assistant.status !== "failed" &&
        assistant.status !== "aborted"
      ) {
        throw new AiConversationError("chat_turn_already_started", 409);
      }
      await tx
        .update(aiMessages)
        .set({
          parts: partsRecord(input.assistantMessage.parts),
          status: "streaming",
        })
        .where(eq(aiMessages.id, assistant.id));
    } else {
      if (userSeq === null) {
        throw new AiConversationError("invalid_chat_turn", 400);
      }
      const [existingAssistant] = await tx
        .select()
        .from(aiMessages)
        .where(
          and(
            eq(aiMessages.conversationId, input.conversationId),
            eq(aiMessages.messageId, input.assistantMessageId),
          ),
        )
        .limit(1);
      if (existingAssistant) {
        if (
          existingAssistant.role !== "assistant" ||
          existingAssistant.seq !== userSeq + 1
        ) {
          throw new AiConversationError("message_id_conflict", 409);
        }
        if (
          existingAssistant.status !== "failed" &&
          existingAssistant.status !== "aborted"
        ) {
          throw new AiConversationError("chat_turn_already_started", 409);
        }
        await tx
          .update(aiMessages)
          .set({ parts: [], status: "streaming" })
          .where(eq(aiMessages.id, existingAssistant.id));
      } else {
        await tx.insert(aiMessages).values({
          id: crypto.randomUUID(),
          conversationId: input.conversationId,
          messageId: input.assistantMessageId,
          seq: userSeq + 1,
          role: "assistant",
          parts: [],
          attachments: [],
          images: [],
          notes: [],
          status: "streaming",
        });
      }
    }

    await tx
      .update(aiConversations)
      .set({
        title: input.userMessage && userSeq === 0
          ? conversationTitleFromParts(input.userMessage.parts)
          : conversation.title,
        updatedAt: now,
      })
      .where(eq(aiConversations.id, input.conversationId));
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new AiConversationError("message_id_conflict", 409);
    }
    throw error;
  }
}

export async function finishAiAssistantMessage(input: {
  userId: string;
  conversationId: string;
  messageId: string;
  parts?: unknown[];
  status: AiAssistantMessageStatus;
}) {
  const [conversation] = await db
    .select({ id: aiConversations.id })
    .from(aiConversations)
    .where(
      and(
        eq(aiConversations.id, input.conversationId),
        eq(aiConversations.userId, input.userId),
      ),
    )
    .limit(1);
  if (!conversation) return;

  const update: {
    status: AiAssistantMessageStatus;
    parts?: Record<string, unknown>[];
  } = {
    status: input.status,
    ...(input.parts ? { parts: partsRecord(input.parts) } : {}),
  };
  const [message] = await db
    .update(aiMessages)
    .set(update)
    .where(
      and(
        eq(aiMessages.conversationId, input.conversationId),
        eq(aiMessages.messageId, input.messageId),
        eq(aiMessages.role, "assistant"),
      ),
    )
    .returning({ id: aiMessages.id });
  if (!message) return;

  await db
    .update(aiConversations)
    .set({ updatedAt: new Date() })
    .where(eq(aiConversations.id, input.conversationId));
}

function partsContainCompletedToolOutput(parts: unknown[]): boolean {
  if (!Array.isArray(parts)) return false;
  return parts.some((part) => {
    if (!isRecord(part) || typeof part.type !== "string") return false;
    const isTool =
      part.type === "dynamic-tool" || part.type.startsWith("tool-");
    return isTool && part.state === "output-available";
  });
}

/**
 * Deletes a failed user turn and its unanswered assistant placeholder so the
 * client's rollback matches stored history and does not leave ghost messages.
 * Refuses to remove turns that already produced real tool side effects.
 */
export async function rollbackAiChatTurn(input: {
  userId: string;
  conversationId: string;
  userMessageId: string;
  assistantMessageId?: string;
}): Promise<{ removed: number }> {
  return db.transaction(async (tx) => {
    const [conversation] = await tx
      .select()
      .from(aiConversations)
      .where(
        and(
          eq(aiConversations.id, input.conversationId),
          eq(aiConversations.userId, input.userId),
        ),
      )
      .for("update")
      .limit(1);
    if (!conversation) return { removed: 0 };

    const rows = await tx
      .select({
        id: aiMessages.id,
        messageId: aiMessages.messageId,
        seq: aiMessages.seq,
        role: aiMessages.role,
        parts: aiMessages.parts,
      })
      .from(aiMessages)
      .where(eq(aiMessages.conversationId, input.conversationId))
      .orderBy(asc(aiMessages.seq));

    const userRow = rows.find(
      (row) => row.messageId === input.userMessageId && row.role === "user",
    );
    if (!userRow) return { removed: 0 };

    const nextRow = rows.find((row) => row.seq === userRow.seq + 1);
    const assistantRow =
      nextRow &&
      nextRow.role === "assistant" &&
      (!input.assistantMessageId || nextRow.messageId === input.assistantMessageId)
        ? nextRow
        : undefined;

    if (assistantRow && partsContainCompletedToolOutput(assistantRow.parts)) {
      return { removed: 0 };
    }

    const targetIds = assistantRow
      ? [userRow.id, assistantRow.id]
      : [userRow.id];
    await tx.delete(aiMessages).where(inArray(aiMessages.id, targetIds));

    let nextTitle = conversation.title;
    if (userRow.seq === 0) {
      const [firstRemainingUser] = await tx
        .select({ parts: aiMessages.parts })
        .from(aiMessages)
        .where(
          and(
            eq(aiMessages.conversationId, input.conversationId),
            eq(aiMessages.role, "user"),
          ),
        )
        .orderBy(asc(aiMessages.seq))
        .limit(1);
      nextTitle = firstRemainingUser
        ? conversationTitleFromParts(firstRemainingUser.parts)
        : "未命名会话";
    }

    await tx
      .update(aiConversations)
      .set({ title: nextTitle, updatedAt: new Date() })
      .where(eq(aiConversations.id, input.conversationId));

    return { removed: targetIds.length };
  });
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
    // An aborted or failed turn with no response parts should not come back
    // as an empty assistant bubble on history reload.
    if (
      row.role === "assistant" &&
      (row.status === "aborted" || row.status === "failed") &&
      (!Array.isArray(row.parts) || row.parts.length === 0)
    ) {
      continue;
    }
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
  try {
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
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new AiConversationError("message_id_conflict", 409);
    }
    throw error;
  }
}

export async function saveAiConversation(
  userId: string,
  conversationId: string,
  input: SaveAiConversationInput,
) {
  const now = new Date();
  try {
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
        .for("update")
        .limit(1);
      if (!existing) {
        throw new AiConversationError("conversation_not_found", 404);
      }

      const existingRows = await tx
        .select({
          messageId: aiMessages.messageId,
          status: aiMessages.status,
        })
        .from(aiMessages)
        .where(eq(aiMessages.conversationId, conversationId));
      // Never overwrite an active streaming or tool-waiting turn with a client
      // snapshot, which would drop messages or wash status to "completed".
      if (
        existingRows.some(
          (row) =>
            row.status === "streaming" || row.status === "waiting_for_tool",
        )
      ) {
        throw new AiConversationError("chat_turn_already_started", 409);
      }

      const statusByMessageId = new Map(
        existingRows.map((row) => [row.messageId, row.status]),
      );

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
          .values(
            messageRows(userId, conversationId, input).map((row) => ({
              ...row,
              status: statusByMessageId.get(row.messageId) ?? "completed",
            })),
          );
      }
      return updated;
    });
    return toSummary(conversation);
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new AiConversationError("message_id_conflict", 409);
    }
    throw error;
  }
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
