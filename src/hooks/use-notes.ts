"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { localDb, type LocalFolder, type LocalNote } from "@/lib/local-db";

export interface NotesQuery {
  notes: LocalNote[];
  isLoading: boolean;
}

export function useNotesQuery(
  search = "",
  folderId: string | null = null,
  tagId: string | null = null,
  isTrash = false,
): NotesQuery {
  const result = useLiveQuery(async () => {
    const query = search.trim().toLowerCase();
    const notes = await localDb.notes.orderBy("updatedAt").reverse().toArray();
    return notes.filter(
      (note) =>
        Boolean(note.deletedAt) === isTrash &&
        (!isTrash || !note.purgePending) &&
        (!isTrash ||
          !note.accessRole ||
          note.accessRole === "owner") &&
        (isTrash || !folderId || note.folderId === folderId) &&
        (!tagId || note.tagIds.includes(tagId)) &&
        (!query ||
          note.title.toLowerCase().includes(query) ||
          note.content.toLowerCase().includes(query)),
    );
  }, [search, folderId, tagId, isTrash]);

  return { notes: result ?? [], isLoading: result === undefined };
}

export function useFolders(): LocalFolder[] {
  return (
    useLiveQuery(async () => {
      const folders = await localDb.folders.toArray();
      return folders
        .filter((folder) => !folder.deletedAt)
        .sort(
          (a, b) =>
            Number(b.isDefault) - Number(a.isDefault) ||
            a.name.localeCompare(b.name, "zh-CN"),
        );
    }, []) ?? []
  );
}

export function useNote(id: string | null) {
  return useLiveQuery(
    () => (id ? localDb.notes.get(id) : undefined),
    [id],
  );
}

export function useTags() {
  return (
    useLiveQuery(async () => {
      const tags = await localDb.tags.orderBy("name").toArray();
      return tags
        .filter((tag) => !tag.deletedAt)
        .sort((a, b) => a.name.localeCompare(b.name, "zh-CN"));
    }, []) ?? []
  );
}

export interface NoteStats {
  total: number;
  trashTotal: number;
  folderCounts: Record<string, number>;
  tagCounts: Record<string, number>;
  isLoading: boolean;
}

export function useNoteStats(): NoteStats {
  const result = useLiveQuery(async () => {
    const notes = await localDb.notes.toArray();
    const tagCounts: Record<string, number> = {};
    const folderCounts: Record<string, number> = {};
    let total = 0;
    let trashTotal = 0;
    for (const note of notes) {
      if (note.deletedAt) {
        if (
          !note.purgePending &&
          (!note.accessRole || note.accessRole === "owner")
        ) {
          trashTotal += 1;
        }
        continue;
      }
      total += 1;
      folderCounts[note.folderId] = (folderCounts[note.folderId] ?? 0) + 1;
      for (const tagId of note.tagIds) {
        tagCounts[tagId] = (tagCounts[tagId] ?? 0) + 1;
      }
    }
    return { total, trashTotal, folderCounts, tagCounts };
  }, []);

  return {
    total: result?.total ?? 0,
    trashTotal: result?.trashTotal ?? 0,
    folderCounts: result?.folderCounts ?? {},
    tagCounts: result?.tagCounts ?? {},
    isLoading: result === undefined,
  };
}

export function usePendingCount() {
  return useLiveQuery(() => localDb.outbox.count(), []) ?? 0;
}
