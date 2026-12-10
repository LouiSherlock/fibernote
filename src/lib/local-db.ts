import Dexie, { type EntityTable, type Table } from "dexie";

export type LocalNoteRole = "owner" | "editor" | "viewer";

export interface LocalNote {
  id: string;
  ownerId?: string;
  accessRole?: LocalNoteRole;
  folderId: string;
  title: string;
  content: string;
  contentType: "markdown";
  tagIds: string[];
  version: number;
  deletedAt: string | null;
  purgePending?: boolean;
  updatedAt: string;
}

export interface LocalDocument {
  noteId: string;
  state: Uint8Array;
  syncedVector: Uint8Array;
  version: number;
  dirty?: boolean;
  updatedAt: string;
}

export interface LocalTag {
  id: string;
  name: string;
  color: string | null;
  version: number;
  seq: number;
  deletedAt: string | null;
  updatedAt: string;
}

export interface LocalFolder {
  id: string;
  name: string;
  isDefault: boolean;
  version: number;
  seq: number;
  deletedAt: string | null;
  updatedAt: string;
}

interface OutboxBase {
  operationId: string;
  baseVersion: number;
  createdAt: number;
  inFlight: 0 | 1;
}

export type NoteOutboxOp = OutboxBase & {
  entity: "note";
  noteId: string;
  action: "upsert" | "delete" | "purge";
  payload?: {
    folderId?: string;
    title: string;
    content: string;
    contentType: "markdown";
    tagIds: string[];
  };
};

export type FolderOutboxOp = OutboxBase & {
  entity: "folder";
  folderId: string;
  action: "upsert" | "delete";
  payload?: { name: string; isDefault: boolean };
};

export type TagOutboxOp = OutboxBase & {
  entity: "tag";
  tagId: string;
  action: "upsert" | "delete";
  payload?: { name: string; color: string | null };
};

export type OutboxOp = NoteOutboxOp | TagOutboxOp | FolderOutboxOp;

export interface Meta {
  key: string;
  value: string;
}

export const localDb = new Dexie("cloud-notes") as Dexie & {
  notes: EntityTable<LocalNote, "id">;
  tags: EntityTable<LocalTag, "id">;
  folders: EntityTable<LocalFolder, "id">;
  documents: EntityTable<LocalDocument, "noteId">;
  outbox: Table<OutboxOp, string>;
  meta: EntityTable<Meta, "key">;
};

localDb.version(1).stores({
  notes: "id, updatedAt",
  tags: "id, name, updatedAt",
  outbox: "operationId, noteId, tagId, createdAt",
  meta: "key",
});

localDb.version(2).stores({
  notes: "id, updatedAt, folderId, deletedAt",
  tags: "id, name, updatedAt, deletedAt",
  folders: "id, name, seq, deletedAt",
  outbox: "operationId, noteId, tagId, folderId, createdAt",
  meta: "key",
});

// Add the Yjs document cache without discarding existing local notes. New
// note fields are optional, so a Dexie upgrade only needs to create the table.
localDb.version(3).stores({
  notes: "id, updatedAt, folderId, deletedAt, accessRole",
  tags: "id, name, updatedAt, deletedAt",
  folders: "id, name, seq, deletedAt",
  documents: "noteId, updatedAt",
  outbox: "operationId, noteId, tagId, folderId, createdAt",
  meta: "key",
});
