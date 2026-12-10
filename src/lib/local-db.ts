import Dexie, { type EntityTable, type Table } from "dexie";

export interface LocalNote {
  id: string;
  title: string;
  content: string;
  contentType: "markdown";
  tagIds: string[];
  version: number;
  deletedAt: string | null;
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

interface OutboxBase {
  operationId: string;
  baseVersion: number;
  createdAt: number;
  inFlight: 0 | 1;
}

export type NoteOutboxOp = OutboxBase & {
  entity: "note";
  noteId: string;
  action: "upsert" | "delete";
  payload?: {
    title: string;
    content: string;
    contentType: "markdown";
    tagIds: string[];
  };
};

export type TagOutboxOp = OutboxBase & {
  entity: "tag";
  tagId: string;
  action: "upsert" | "delete";
  payload?: { name: string; color: string | null };
};

export type OutboxOp = NoteOutboxOp | TagOutboxOp;

export interface Meta {
  key: string;
  value: string;
}

export const localDb = new Dexie("cloud-notes") as Dexie & {
  notes: EntityTable<LocalNote, "id">;
  tags: EntityTable<LocalTag, "id">;
  outbox: Table<OutboxOp, string>;
  meta: EntityTable<Meta, "key">;
};

localDb.version(1).stores({
  notes: "id, updatedAt",
  tags: "id, name, updatedAt",
  outbox: "operationId, noteId, tagId, createdAt",
  meta: "key",
});
