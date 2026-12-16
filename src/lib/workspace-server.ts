import {
  and,
  desc,
  eq,
  ilike,
  inArray,
  isNotNull,
  isNull,
  or,
  sql,
  type SQL,
} from "drizzle-orm";
import { folders, noteMembers, notes, tags } from "@/db/schema";
import { db } from "@/lib/db";
import type { NoteAccess } from "@/lib/note-access";
import type {
  Folder,
  Note,
  NoteListItem,
  NotePatch,
  NoteRole,
  NoteSummary,
  Tag,
  Workspace,
  WorkspaceStats,
} from "@/lib/workspace-types";

export const DEFAULT_FOLDER_NAME = "默认笔记";
const PREVIEW_LENGTH = 120;
const SEARCH_LIMIT = 200;

export class WorkspaceError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
  ) {
    super(code);
  }
}

type FolderRow = typeof folders.$inferSelect;
type NoteRow = typeof notes.$inferSelect;
type TagRow = typeof tags.$inferSelect;

// List queries select only fields needed by their UI; trash rows additionally
// select a short body excerpt for the trash preview.
const noteHeadColumns = {
  id: notes.id,
  folderId: notes.folderId,
  title: notes.title,
  tagIds: notes.tagIds,
  isPinned: notes.isPinned,
  updatedAt: notes.updatedAt,
};

const noteTrashHeadColumns = {
  ...noteHeadColumns,
  contentHead: sql<string>`left(${notes.content}, 240)`,
};

type NoteListRow = {
  id: string;
  folderId: string;
  title: string;
  tagIds: string[];
  isPinned: boolean;
  updatedAt: Date;
  contentHead?: string;
};

function toFolder(row: FolderRow): Folder {
  return { id: row.id, name: row.name, isDefault: row.isDefault };
}

function toTag(row: TagRow): Tag {
  return { id: row.id, name: row.name };
}

export function notePreview(content: string) {
  const plain = content
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/[#>*_~`[\]()!-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return plain.length > PREVIEW_LENGTH
    ? `${plain.slice(0, PREVIEW_LENGTH)}…`
    : plain;
}

function toNoteSummary(row: NoteRow, role: NoteRole): NoteSummary {
  return {
    id: row.id,
    ownerId: row.userId,
    accessRole: role,
    folderId: row.folderId,
    title: row.title,
    preview: notePreview(row.content),
    tagIds: row.tagIds,
    isPinned: row.isPinned,
    deletedAt: row.deletedAt?.toISOString() ?? null,
    updatedAt: row.updatedAt.toISOString(),
  };
}

// Full note, used for the editor and for writes that must return the body.
export function toNote(row: NoteRow, role: NoteRole): Note {
  return {
    ...toNoteSummary(row, role),
    content: row.content,
  };
}

export function isUniqueViolation(error: unknown) {
  const candidates: unknown[] = [error];
  if (typeof error === "object" && error !== null && "cause" in error) {
    candidates.push(error.cause);
  }
  return candidates.some(
    (candidate) =>
      typeof candidate === "object" &&
      candidate !== null &&
      "code" in candidate &&
      candidate.code === "23505",
  );
}

async function findActiveFolder(userId: string, folderId: string) {
  const [row] = await db
    .select()
    .from(folders)
    .where(and(eq(folders.id, folderId), eq(folders.userId, userId)))
    .limit(1);
  return row ?? null;
}

async function activeOwnedTagIds(userId: string, tagIds: string[]) {
  const unique = [...new Set(tagIds)];
  if (unique.length === 0) return [];
  const rows = await db
    .select({ id: tags.id })
    .from(tags)
    .where(and(eq(tags.userId, userId), inArray(tags.id, unique)));
  const active = new Set(rows.map((row) => row.id));
  return unique.filter((id) => active.has(id));
}

export async function ensureDefaultFolder(userId: string) {
  const [existing] = await db
    .select()
    .from(folders)
    .where(and(eq(folders.userId, userId), eq(folders.isDefault, true)))
    .limit(1);
  if (existing) return existing;

  const [created] = await db
    .insert(folders)
    .values({
      id: crypto.randomUUID(),
      userId,
      name: DEFAULT_FOLDER_NAME,
      isDefault: true,
    })
    .onConflictDoNothing()
    .returning();
  if (created) return created;

  const [again] = await db
    .select()
    .from(folders)
    .where(and(eq(folders.userId, userId), eq(folders.isDefault, true)))
    .limit(1);
  if (!again) throw new Error("Could not initialize the default folder.");
  return again;
}

/** Folder list used by the AI tools when creating a note. */
export async function listFolders(userId: string): Promise<Folder[]> {
  await ensureDefaultFolder(userId);
  const rows = await db
    .select()
    .from(folders)
    .where(eq(folders.userId, userId));
  return rows.map(toFolder);
}

export async function getWorkspace(userId: string): Promise<Workspace> {
  await ensureDefaultFolder(userId);

  const [folderRows, tagRows, ownedRows, sharedRows] = await Promise.all([
    db.select().from(folders).where(eq(folders.userId, userId)),
    db.select().from(tags).where(eq(tags.userId, userId)),
    db
      .select({ folderId: notes.folderId, tagIds: notes.tagIds, deletedAt: notes.deletedAt })
      .from(notes)
      .where(eq(notes.userId, userId)),
    db
      .select({ folderId: notes.folderId, tagIds: notes.tagIds, deletedAt: notes.deletedAt })
      .from(noteMembers)
      .innerJoin(notes, eq(notes.id, noteMembers.noteId))
      .where(
        and(
          eq(noteMembers.userId, userId),
          isNull(noteMembers.revokedAt),
          isNull(notes.deletedAt),
        ),
      ),
  ]);

  const stats: WorkspaceStats = {
    total: 0,
    trashTotal: 0,
    folderCounts: {},
    tagCounts: {},
  };
  for (const note of [...ownedRows, ...sharedRows]) {
    if (note.deletedAt) {
      stats.trashTotal += 1;
      continue;
    }
    stats.total += 1;
    stats.folderCounts[note.folderId] =
      (stats.folderCounts[note.folderId] ?? 0) + 1;
    for (const tagId of note.tagIds) {
      stats.tagCounts[tagId] = (stats.tagCounts[tagId] ?? 0) + 1;
    }
  }

  return {
    folders: folderRows.map(toFolder),
    tags: tagRows.map(toTag),
    stats,
  };
}

export interface NoteListFilters {
  folderId?: string;
  tagId?: string;
  pinned?: boolean;
  trash: boolean;
  query: string;
}

// Fetches only note heads for one list key. The full body is returned by
// GET /api/notes/[id] only after the user opens a note.
export async function listWorkspaceNotes(
  userId: string,
  filters: NoteListFilters,
): Promise<NoteListItem[]> {
  const ownedConditions: SQL[] = [eq(notes.userId, userId)];
  const sharedConditions: SQL[] = [
    eq(noteMembers.userId, userId),
    isNull(noteMembers.revokedAt),
  ];

  if (filters.trash) {
    ownedConditions.push(isNotNull(notes.deletedAt));
    // Trash is private to the owner; shared notes are never returned here.
  } else {
    ownedConditions.push(isNull(notes.deletedAt));
    sharedConditions.push(isNull(notes.deletedAt));
  }

  if (filters.folderId) {
    ownedConditions.push(eq(notes.folderId, filters.folderId));
    sharedConditions.push(eq(notes.folderId, filters.folderId));
  }
  if (filters.tagId) {
    const tagContains = sql`${notes.tagIds} @> ${JSON.stringify([filters.tagId])}::jsonb`;
    ownedConditions.push(tagContains);
    sharedConditions.push(tagContains);
  }
  if (filters.pinned !== undefined) {
    const pinnedCondition = eq(notes.isPinned, filters.pinned);
    ownedConditions.push(pinnedCondition);
    sharedConditions.push(pinnedCondition);
  }

  const query = filters.query.trim();
  if (query) {
    const pattern = `%${query.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
    const matches = or(ilike(notes.title, pattern), ilike(notes.content, pattern));
    if (matches) {
      ownedConditions.push(matches);
      sharedConditions.push(matches);
    }
  }

  const [ownedRows, sharedRows] = await Promise.all([
    db
      .select(filters.trash ? noteTrashHeadColumns : noteHeadColumns)
      .from(notes)
      .where(and(...ownedConditions))
      .orderBy(desc(notes.isPinned), desc(notes.updatedAt))
      .limit(query ? SEARCH_LIMIT : 1000),
    filters.trash
      ? Promise.resolve([])
      : db
          .select({ ...noteHeadColumns, role: noteMembers.role })
          .from(noteMembers)
          .innerJoin(notes, eq(notes.id, noteMembers.noteId))
          .where(and(...sharedConditions))
          .orderBy(desc(notes.isPinned), desc(notes.updatedAt))
          .limit(query ? SEARCH_LIMIT : 1000),
  ]);

  const toListItem = (
    row: NoteListRow,
    role: NoteRole,
  ): NoteListItem => ({
    id: row.id,
    accessRole: role,
    folderId: row.folderId,
    title: row.title,
    tagIds: row.tagIds,
    isPinned: row.isPinned,
    ...(filters.trash ? { preview: notePreview(row.contentHead ?? "") } : {}),
    updatedAt: row.updatedAt.toISOString(),
  });

  return [
    ...ownedRows.map((row) => toListItem(row, "owner")),
    ...sharedRows.map((row) => toListItem(row, row.role)),
  ].sort((a, b) => {
    if (!filters.trash) {
      const pinnedDiff = Number(b.isPinned) - Number(a.isPinned);
      if (pinnedDiff !== 0) return pinnedDiff;
    }
    return b.updatedAt.localeCompare(a.updatedAt);
  });
}

export async function createFolder(userId: string, name: string) {
  try {
    const [row] = await db
      .insert(folders)
      .values({ id: crypto.randomUUID(), userId, name })
      .returning();
    return toFolder(row);
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new WorkspaceError("duplicate_name", 409);
    }
    throw error;
  }
}

export async function renameFolder(userId: string, id: string, name: string) {
  const current = await findActiveFolder(userId, id);
  if (!current) throw new WorkspaceError("folder_not_found", 404);
  if (current.isDefault && name !== DEFAULT_FOLDER_NAME) {
    throw new WorkspaceError("default_folder", 400);
  }
  try {
    const [row] = await db
      .update(folders)
      .set({ name })
      .where(eq(folders.id, id))
      .returning();
    return toFolder(row);
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new WorkspaceError("duplicate_name", 409);
    }
    throw error;
  }
}

export async function deleteFolder(userId: string, id: string) {
  const current = await findActiveFolder(userId, id);
  if (!current) throw new WorkspaceError("folder_not_found", 404);
  if (current.isDefault) throw new WorkspaceError("default_folder", 400);

  const defaultFolder = await ensureDefaultFolder(userId);
  const now = new Date();
  await db.transaction(async (tx) => {
    await tx
      .update(notes)
      .set({ folderId: defaultFolder.id, updatedAt: now })
      .where(and(eq(notes.userId, userId), eq(notes.folderId, id)));
    await tx.delete(folders).where(eq(folders.id, id));
  });
}

export async function createTag(userId: string, name: string) {
  try {
    const [row] = await db
      .insert(tags)
      .values({
        id: crypto.randomUUID(),
        userId,
        name,
      })
      .returning();
    return toTag(row);
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new WorkspaceError("duplicate_name", 409);
    }
    throw error;
  }
}

export async function updateTag(userId: string, id: string, name: string) {
  const [current] = await db
    .select()
    .from(tags)
    .where(and(eq(tags.id, id), eq(tags.userId, userId)))
    .limit(1);
  if (!current) throw new WorkspaceError("tag_not_found", 404);
  try {
    const [row] = await db
      .update(tags)
      .set({ name })
      .where(eq(tags.id, id))
      .returning();
    return toTag(row);
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new WorkspaceError("duplicate_name", 409);
    }
    throw error;
  }
}

export async function deleteTag(userId: string, id: string) {
  await db.transaction(async (tx) => {
    const [current] = await tx
      .select({ id: tags.id })
      .from(tags)
      .where(and(eq(tags.id, id), eq(tags.userId, userId)))
      .limit(1);
    if (!current) throw new WorkspaceError("tag_not_found", 404);

    await tx.delete(tags).where(eq(tags.id, id));

    const owned = await tx
      .select({ id: notes.id, tagIds: notes.tagIds })
      .from(notes)
      .where(eq(notes.userId, userId));
    for (const note of owned) {
      if (!note.tagIds.includes(id)) continue;
      await tx
        .update(notes)
        .set({ tagIds: note.tagIds.filter((tagId) => tagId !== id) })
        .where(eq(notes.id, note.id));
    }
  });
}

export async function createNote(
  userId: string,
  input: { folderId?: string; title: string; content: string; tagIds: string[] },
) {
  const folderId = input.folderId ?? (await ensureDefaultFolder(userId)).id;
  const folder = await findActiveFolder(userId, folderId);
  if (!folder) throw new WorkspaceError("folder_not_found", 400);

  const [row] = await db
    .insert(notes)
    .values({
      id: crypto.randomUUID(),
      userId,
      folderId,
      title: input.title.slice(0, 500),
      content: input.content.slice(0, 1_000_000),
      tagIds: await activeOwnedTagIds(userId, input.tagIds),
    })
    .returning();
  return toNote(row, "owner");
}

export async function updateNote(access: NoteAccess, patch: NotePatch) {
  const { note, role } = access;
  if (role === "viewer") throw new WorkspaceError("forbidden", 403);
  if (note.deletedAt) throw new WorkspaceError("note_deleted", 409);

  // Collaborators can edit the body and title only; folder and tags stay with the owner.
  const effective: NotePatch =
    role === "owner"
      ? patch
      : { title: patch.title, content: patch.content };

  let folderId = note.folderId;
  if (effective.folderId !== undefined) {
    const folder = await findActiveFolder(note.userId, effective.folderId);
    if (!folder) throw new WorkspaceError("folder_not_found", 400);
    folderId = folder.id;
  }

  const isPinOnlyChange =
    effective.isPinned !== undefined &&
    effective.folderId === undefined &&
    effective.title === undefined &&
    effective.content === undefined &&
    effective.tagIds === undefined;

  const [row] = await db
    .update(notes)
    .set({
      folderId,
      title: effective.title?.slice(0, 500) ?? note.title,
      content: effective.content?.slice(0, 1_000_000) ?? note.content,
      tagIds:
        effective.tagIds !== undefined
          ? await activeOwnedTagIds(note.userId, effective.tagIds)
          : note.tagIds,
      isPinned: effective.isPinned ?? note.isPinned,
      updatedAt: isPinOnlyChange ? note.updatedAt : new Date(),
    })
    .where(eq(notes.id, note.id))
    .returning();
  return toNote(row, role);
}

export async function trashNote(access: NoteAccess) {
  if (access.role !== "owner") throw new WorkspaceError("forbidden", 403);
  const now = new Date();
  await db
    .update(notes)
    .set({ deletedAt: now, updatedAt: now })
    .where(eq(notes.id, access.note.id));
}

export async function trashNotes(userId: string, ids: string[]) {
  if (ids.length === 0) return 0;
  const now = new Date();
  const trashed = await db
    .update(notes)
    .set({ deletedAt: now, updatedAt: now })
    .where(
      and(
        eq(notes.userId, userId),
        inArray(notes.id, ids),
        isNull(notes.deletedAt),
      ),
    )
    .returning({ id: notes.id });
  return trashed.length;
}

export async function moveNotes(
  userId: string,
  ids: string[],
  folderId: string,
) {
  if (ids.length === 0) return 0;
  const folder = await findActiveFolder(userId, folderId);
  if (!folder) throw new WorkspaceError("folder_not_found", 400);
  const moved = await db
    .update(notes)
    .set({ folderId: folder.id, updatedAt: new Date() })
    .where(
      and(
        eq(notes.userId, userId),
        inArray(notes.id, ids),
        isNull(notes.deletedAt),
      ),
    )
    .returning({ id: notes.id });
  return moved.length;
}

export async function restoreNote(access: NoteAccess) {
  if (access.role !== "owner") throw new WorkspaceError("forbidden", 403);
  const { note } = access;
  const folder = await findActiveFolder(note.userId, note.folderId);
  const folderId = folder
    ? folder.id
    : (await ensureDefaultFolder(note.userId)).id;
  const activeTags = await activeOwnedTagIds(note.userId, note.tagIds);
  await db
    .update(notes)
    .set({
      deletedAt: null,
      folderId,
      tagIds: activeTags,
      updatedAt: new Date(),
    })
    .where(eq(notes.id, note.id));
}

async function restoreNoteRows(rows: (typeof notes.$inferSelect)[]) {
  for (const note of rows) {
    await restoreNote({ note, role: "owner" });
  }
  return rows.map((note) => ({ noteId: note.id, title: note.title }));
}

export async function restoreTrash(userId: string) {
  const rows = await db
    .select()
    .from(notes)
    .where(and(eq(notes.userId, userId), isNotNull(notes.deletedAt)));
  return restoreNoteRows(rows);
}

export async function restoreTrashNotes(userId: string, noteIds: string[]) {
  const uniqueIds = Array.from(new Set(noteIds));
  if (uniqueIds.length === 0) return [];
  const rows = await db
    .select()
    .from(notes)
    .where(
      and(
        eq(notes.userId, userId),
        isNotNull(notes.deletedAt),
        inArray(notes.id, uniqueIds),
      ),
    );
  if (rows.length !== uniqueIds.length) {
    throw new WorkspaceError("not_in_trash", 400);
  }
  const byId = new Map(rows.map((note) => [note.id, note]));
  return restoreNoteRows(
    uniqueIds.map((id) => byId.get(id)).filter((note) => note !== undefined),
  );
}

export async function purgeNote(access: NoteAccess) {
  if (access.role !== "owner") throw new WorkspaceError("forbidden", 403);
  if (!access.note.deletedAt) throw new WorkspaceError("not_in_trash", 400);
  await db.delete(notes).where(eq(notes.id, access.note.id));
}

export async function emptyTrash(userId: string) {
  await db
    .delete(notes)
    .where(and(eq(notes.userId, userId), isNotNull(notes.deletedAt)));
}

export function workspaceErrorResponse(error: unknown) {
  if (error instanceof WorkspaceError) {
    return Response.json({ error: error.code }, { status: error.status });
  }
  console.error("Workspace request failed", error);
  return Response.json({ error: "server_error" }, { status: 500 });
}
