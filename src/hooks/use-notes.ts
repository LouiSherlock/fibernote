"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { localDb, type LocalNote } from "@/lib/local-db";

export interface NotesQuery {
  notes: LocalNote[];
  isLoading: boolean;
}

export function useNotesQuery(
  search = "",
  tagId: string | null = null,
): NotesQuery {
  const result = useLiveQuery(async () => {
    const query = search.trim().toLowerCase();
    const notes = await localDb.notes.orderBy("updatedAt").reverse().toArray();
    return notes.filter(
      (note) =>
        !note.deletedAt &&
        (!tagId || note.tagIds.includes(tagId)) &&
        (!query ||
          note.title.toLowerCase().includes(query) ||
          note.content.toLowerCase().includes(query)),
    );
  }, [search, tagId]);

  return { notes: result ?? [], isLoading: result === undefined };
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
  tagCounts: Record<string, number>;
  isLoading: boolean;
}

export function useNoteStats(): NoteStats {
  const result = useLiveQuery(async () => {
    const notes = await localDb.notes.toArray();
    const tagCounts: Record<string, number> = {};
    let total = 0;
    for (const note of notes) {
      if (note.deletedAt) continue;
      total += 1;
      for (const tagId of note.tagIds) {
        tagCounts[tagId] = (tagCounts[tagId] ?? 0) + 1;
      }
    }
    return { total, tagCounts };
  }, []);

  return {
    total: result?.total ?? 0,
    tagCounts: result?.tagCounts ?? {},
    isLoading: result === undefined,
  };
}

export function usePendingCount() {
  return useLiveQuery(() => localDb.outbox.count(), []) ?? 0;
}
