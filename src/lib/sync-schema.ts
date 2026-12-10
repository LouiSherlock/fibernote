import { z } from "zod";

const operationBase = {
  operationId: z.string().uuid(),
  baseVersion: z.number().int().min(0),
};

const noteEntity = z.literal("note").default("note");

const noteOperationSchema = z.discriminatedUnion("action", [
  z.object({
    ...operationBase,
    entity: noteEntity,
    noteId: z.string().uuid(),
    action: z.literal("upsert"),
    payload: z.object({
      folderId: z.string().uuid().optional(),
      title: z.string().max(500),
      content: z.string().max(1_000_000),
      contentType: z.literal("markdown"),
      tagIds: z.array(z.string().uuid()).max(50).optional(),
    }),
  }),
  z.object({
    ...operationBase,
    entity: noteEntity,
    noteId: z.string().uuid(),
    action: z.literal("delete"),
  }),
  z.object({
    ...operationBase,
    entity: noteEntity,
    noteId: z.string().uuid(),
    action: z.literal("purge"),
  }),
]);

const tagOperationSchema = z.discriminatedUnion("action", [
  z.object({
    ...operationBase,
    entity: z.literal("tag"),
    tagId: z.string().uuid(),
    action: z.literal("upsert"),
    payload: z.object({
      name: z.string().trim().min(1).max(50),
      color: z.string().regex(/^#[0-9a-f]{6}$/i).nullable().default(null),
    }),
  }),
  z.object({
    ...operationBase,
    entity: z.literal("tag"),
    tagId: z.string().uuid(),
    action: z.literal("delete"),
  }),
]);

const folderOperationSchema = z.discriminatedUnion("action", [
  z.object({
    ...operationBase,
    entity: z.literal("folder"),
    folderId: z.string().uuid(),
    action: z.literal("upsert"),
    payload: z.object({
      name: z.string().trim().min(1).max(50),
      isDefault: z.boolean().default(false),
    }),
  }),
  z.object({
    ...operationBase,
    entity: z.literal("folder"),
    folderId: z.string().uuid(),
    action: z.literal("delete"),
  }),
]);

export const syncOperationSchema = z.union([
  folderOperationSchema,
  tagOperationSchema,
  noteOperationSchema,
]);

export const pushRequestSchema = z.object({
  deviceId: z.string().uuid(),
  operations: z.array(z.unknown()).max(100),
});

const noteAccessRoleSchema = z.enum([
  "owner",
  "editor",
  "viewer",
  "revoked",
]);

const serverNoteSchema = z.object({
  id: z.string().uuid(),
  ownerId: z.string(),
  folderId: z.string().uuid(),
  title: z.string(),
  content: z.string(),
  contentType: z.literal("markdown"),
  tagIds: z.array(z.string().uuid()),
  version: z.number().int().min(1),
  seq: z.number().int().min(1),
  deletedAt: z.string().datetime().nullable(),
  purgedAt: z.string().datetime().nullable(),
  accessRole: noteAccessRoleSchema.optional(),
  updatedAt: z.string().datetime(),
});

const serverTagSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  color: z.string().nullable(),
  version: z.number().int().min(1),
  seq: z.number().int().min(1),
  deletedAt: z.string().datetime().nullable(),
  updatedAt: z.string().datetime(),
});

const serverFolderSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  isDefault: z.boolean(),
  version: z.number().int().min(1),
  seq: z.number().int().min(1),
  deletedAt: z.string().datetime().nullable(),
  updatedAt: z.string().datetime(),
});

const opResultSchema = z.object({
  operationId: z.string().uuid(),
  status: z.enum(["applied", "conflict", "rejected"]),
  note: serverNoteSchema.optional(),
  tag: serverTagSchema.optional(),
  folder: serverFolderSchema.optional(),
  reason: z
    .enum([
      "not_found",
      "duplicate_name",
      "duplicate_default",
      "default_folder",
      "not_deleted",
      "purged",
      "invalid",
      "forbidden",
    ])
    .optional(),
});

export const pushResponseSchema = z.object({
  results: z.array(opResultSchema),
});

export const pullResponseSchema = z.object({
  folders: z.array(serverFolderSchema),
  notes: z.array(serverNoteSchema),
  tags: z.array(serverTagSchema),
  nextCursor: z.number().int().min(0),
  hasMore: z.boolean(),
});

export const deviceRequestSchema = z.object({
  id: z.string().uuid(),
  name: z.string().trim().min(1).max(100),
  platform: z.enum(["web", "android"]),
});

export type SyncOperation = z.infer<typeof syncOperationSchema>;
export type NoteOperation = z.infer<typeof noteOperationSchema>;
export type TagOperation = z.infer<typeof tagOperationSchema>;
export type FolderOperation = z.infer<typeof folderOperationSchema>;

export type NoteAccessRole = z.infer<typeof noteAccessRoleSchema>;

export type ServerNote = {
  id: string;
  ownerId: string;
  folderId: string;
  title: string;
  content: string;
  contentType: "markdown";
  tagIds: string[];
  version: number;
  seq: number;
  deletedAt: string | null;
  purgedAt: string | null;
  accessRole?: NoteAccessRole;
  updatedAt: string;
};

export type ServerFolder = {
  id: string;
  name: string;
  isDefault: boolean;
  version: number;
  seq: number;
  deletedAt: string | null;
  updatedAt: string;
};

export type ServerTag = {
  id: string;
  name: string;
  color: string | null;
  version: number;
  seq: number;
  deletedAt: string | null;
  updatedAt: string;
};

export type OpStatus = "applied" | "conflict" | "rejected";
export type OpResult = {
  operationId: string;
  status: OpStatus;
  note?: ServerNote;
  tag?: ServerTag;
  folder?: ServerFolder;
  reason?:
    | "not_found"
    | "duplicate_name"
    | "duplicate_default"
    | "default_folder"
    | "not_deleted"
    | "purged"
    | "invalid"
    | "forbidden";
};

export type PushResponse = { results: OpResult[] };
export type PullResponse = {
  folders: ServerFolder[];
  notes: ServerNote[];
  tags: ServerTag[];
  nextCursor: number;
  hasMore: boolean;
};
