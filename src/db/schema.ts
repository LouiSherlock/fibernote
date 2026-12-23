import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { user } from "./auth-schema";

export type StoredAiImage = {
  id: string;
  name: string;
  key: string;
  mediaType: "image/png" | "image/jpeg" | "image/webp";
  size: number;
};

export type StoredAiMessagePart = Record<string, unknown>;

export type StoredAiNoteReference = {
  id: string;
  title: string;
};

export const folders = pgTable(
  "folders",
  {
    id: uuid("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    isDefault: boolean("is_default").notNull().default(false),
  },
  (table) => [
    uniqueIndex("folders_user_active_name_idx").on(
      table.userId,
      sql`lower(${table.name})`,
    ),
    uniqueIndex("folders_user_default_idx")
      .on(table.userId)
      .where(sql`${table.isDefault}`),
  ],
);

export const notes = pgTable(
  "notes",
  {
    id: uuid("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    folderId: uuid("folder_id")
      .notNull()
      .references(() => folders.id, { onDelete: "cascade" }),
    title: text("title").notNull().default(""),
    content: text("content").notNull().default(""),
    tagIds: jsonb("tag_ids").$type<string[]>().notNull().default([]),
    isPinned: boolean("is_pinned").notNull().default(false),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    shareMode: text("share_mode", {
      enum: ["off", "public", "password"],
    })
      .notNull()
      .default("off"),
    shareToken: text("share_token"),
    sharePasswordHash: text("share_password_hash"),
    // Kept so the owner can see and copy the password-protected share link.
    // It is never returned by the public share endpoints.
    sharePasswordText: text("share_password_text"),
    shareUpdatedAt: timestamp("share_updated_at", { withTimezone: true }),
    shareExpiresAt: timestamp("share_expires_at", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("notes_user_updated_idx").on(table.userId, table.updatedAt),
    uniqueIndex("notes_share_token_idx").on(table.shareToken),
    index("notes_folder_id_idx").on(table.folderId),
    index("notes_active_user_folder_updated_idx")
      .on(table.userId, table.folderId, table.updatedAt)
      .where(sql`${table.deletedAt} is null`),
    index("notes_tag_ids_gin_idx").using(
      "gin",
      table.tagIds.op("jsonb_path_ops"),
    ),
  ],
);

export const tags = pgTable(
  "tags",
  {
    id: uuid("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
  },
  (table) => [
    uniqueIndex("tags_user_active_name_idx").on(
      table.userId,
      sql`lower(${table.name})`,
    ),
  ],
);

/**
 * AI conversations are owned by a user and independent from notes. Notes are
 * only attached to individual requests as optional context.
 */
export const aiConversations = pgTable(
  "ai_conversations",
  {
    id: uuid("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    title: text("title").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("ai_conversations_user_updated_idx").on(
      table.userId,
      table.updatedAt,
    ),
  ],
);

export const aiMessages = pgTable(
  "ai_messages",
  {
    id: uuid("id").primaryKey(),
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => aiConversations.id, { onDelete: "cascade" }),
    messageId: text("message_id").notNull(),
    seq: integer("seq").notNull(),
    role: text("role").notNull(),
    status: text("status")
      .$type<
        | "streaming"
        | "waiting_for_tool"
        | "completed"
        | "aborted"
        | "failed"
      >()
      .notNull()
      .default("completed"),
    parts: jsonb("parts").$type<StoredAiMessagePart[]>().notNull().default([]),
    attachments: jsonb("attachments").$type<unknown[]>().notNull().default([]),
    images: jsonb("images").$type<StoredAiImage[]>().notNull().default([]),
    notes: jsonb("notes")
      .$type<StoredAiNoteReference[]>()
      .notNull()
      .default([]),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("ai_messages_conversation_message_idx").on(
      table.conversationId,
      table.messageId,
    ),
    index("ai_messages_conversation_seq_idx").on(
      table.conversationId,
      table.seq,
    ),
  ],
);
