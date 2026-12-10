import { and, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import { folders, noteMembers, notes, tags } from "@/db/schema";
import { db } from "@/lib/db";
import type { NoteAccess } from "@/lib/note-access";
import type {
  Folder,
  Note,
  NotePatch,
  NoteRole,
  Tag,
  Workspace,
} from "@/lib/workspace-types";

export const DEFAULT_FOLDER_NAME = "默认空间";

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

function toFolder(row: FolderRow): Folder {
  return { id: row.id, name: row.name, isDefault: row.isDefault };
}

function toTag(row: TagRow): Tag {
  return { id: row.id, name: row.name, color: row.color };
}

function toNote(row: NoteRow, role: NoteRole): Note {
  return {
    id: row.id,
    ownerId: row.userId,
    accessRole: role,
    folderId: row.folderId,
    title: row.title,
    content: row.content,
    tagIds: row.tagIds,
    deletedAt: row.deletedAt?.toISOString() ?? null,
    updatedAt: row.updatedAt.toISOString(),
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
    .where(
      and(
        eq(folders.id, folderId),
        eq(folders.userId, userId),
        isNull(folders.deletedAt),
      ),
    )
    .limit(1);
  return row ?? null;
}

async function activeOwnedTagIds(userId: string, tagIds: string[]) {
  const unique = [...new Set(tagIds)];
  if (unique.length === 0) return [];
  const rows = await db
    .select({ id: tags.id })
    .from(tags)
    .where(
      and(
        eq(tags.userId, userId),
        inArray(tags.id, unique),
        isNull(tags.deletedAt),
      ),
    );
  const active = new Set(rows.map((row) => row.id));
  return unique.filter((id) => active.has(id));
}

export async function ensureDefaultFolder(userId: string) {
  const [existing] = await db
    .select()
    .from(folders)
    .where(
      and(
        eq(folders.userId, userId),
        eq(folders.isDefault, true),
        isNull(folders.deletedAt),
      ),
    )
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
    .where(
      and(
        eq(folders.userId, userId),
        eq(folders.isDefault, true),
        isNull(folders.deletedAt),
      ),
    )
    .limit(1);
  if (!again) throw new Error("Could not initialize the default folder.");
  return again;
}

export async function getWorkspace(userId: string): Promise<Workspace> {
  await ensureDefaultFolder(userId);

  const [folderRows, tagRows, ownedRows, sharedRows] = await Promise.all([
    db
      .select()
      .from(folders)
      .where(and(eq(folders.userId, userId), isNull(folders.deletedAt))),
    db
      .select()
      .from(tags)
      .where(and(eq(tags.userId, userId), isNull(tags.deletedAt))),
    db.select().from(notes).where(eq(notes.userId, userId)),
    db
      .select({ note: notes, role: noteMembers.role })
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

  return {
    folders: folderRows.map(toFolder),
    tags: tagRows.map(toTag),
    notes: [
      ...ownedRows.map((row) => toNote(row, "owner")),
      ...sharedRows.map((row) => toNote(row.note, row.role)),
    ],
  };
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
      .set({ name, updatedAt: new Date() })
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
    await tx
      .update(folders)
      .set({ deletedAt: now, updatedAt: now })
      .where(eq(folders.id, id));
  });
}

export async function createTag(
  userId: string,
  input: { name: string; color: string | null },
) {
  try {
    const [row] = await db
      .insert(tags)
      .values({
        id: crypto.randomUUID(),
        userId,
        name: input.name,
        color: input.color ?? null,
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

export async function updateTag(
  userId: string,
  id: string,
  input: { name: string; color: string | null },
) {
  const [current] = await db
    .select()
    .from(tags)
    .where(and(eq(tags.id, id), eq(tags.userId, userId), isNull(tags.deletedAt)))
    .limit(1);
  if (!current) throw new WorkspaceError("tag_not_found", 404);
  try {
    const [row] = await db
      .update(tags)
      .set({ name: input.name, color: input.color, updatedAt: new Date() })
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
  const now = new Date();
  await db.transaction(async (tx) => {
    const [current] = await tx
      .select({ id: tags.id })
      .from(tags)
      .where(and(eq(tags.id, id), eq(tags.userId, userId), isNull(tags.deletedAt)))
      .limit(1);
    if (!current) throw new WorkspaceError("tag_not_found", 404);

    await tx
      .update(tags)
      .set({ deletedAt: now, updatedAt: now })
      .where(eq(tags.id, id));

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
      updatedAt: new Date(),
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
