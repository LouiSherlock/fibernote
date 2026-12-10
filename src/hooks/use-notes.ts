"use client";

import { useMemo } from "react";
import { useWorkspace } from "@/lib/workspace-store";
import type { Folder, Note, Tag } from "@/lib/workspace-types";

export interface NotesQuery {
  notes: Note[];
  isLoading: boolean;
}

export function useNotesQuery(
  search = "",
  folderId: string | null = null,
  tagId: string | null = null,
  isTrash = false,
): NotesQuery {
  const allNotes = useWorkspace((state) => state.notes);
  const isLoaded = useWorkspace((state) => state.isLoaded);

  const notes = useMemo(() => {
    const query = search.trim().toLowerCase();
    return allNotes
      .filter(
        (note) =>
          Boolean(note.deletedAt) === isTrash &&
          (!isTrash || note.accessRole === "owner") &&
          (isTrash || !folderId || note.folderId === folderId) &&
          (!tagId || note.tagIds.includes(tagId)) &&
          (!query ||
            note.title.toLowerCase().includes(query) ||
            note.content.toLowerCase().includes(query)),
      )
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, [allNotes, search, folderId, tagId, isTrash]);

  return { notes, isLoading: !isLoaded };
}

export function useFolders(): Folder[] {
  const folders = useWorkspace((state) => state.folders);
  return useMemo(
    () =>
      [...folders].sort(
        (a, b) =>
          Number(b.isDefault) - Number(a.isDefault) ||
          a.name.localeCompare(b.name, "zh-CN"),
      ),
    [folders],
  );
}

export function useNote(id: string | null) {
  const notes = useWorkspace((state) => state.notes);
  return useMemo(
    () => (id ? notes.find((note) => note.id === id) : undefined),
    [notes, id],
  );
}

export function useTags(): Tag[] {
  const tags = useWorkspace((state) => state.tags);
  return useMemo(
    () => [...tags].sort((a, b) => a.name.localeCompare(b.name, "zh-CN")),
    [tags],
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
  const notes = useWorkspace((state) => state.notes);
  const isLoaded = useWorkspace((state) => state.isLoaded);

  return useMemo(() => {
    const tagCounts: Record<string, number> = {};
    const folderCounts: Record<string, number> = {};
    let total = 0;
    let trashTotal = 0;
    for (const note of notes) {
      if (note.deletedAt) {
        if (note.accessRole === "owner") trashTotal += 1;
        continue;
      }
      total += 1;
      folderCounts[note.folderId] = (folderCounts[note.folderId] ?? 0) + 1;
      for (const tagId of note.tagIds) {
        tagCounts[tagId] = (tagCounts[tagId] ?? 0) + 1;
      }
    }
    return { total, trashTotal, folderCounts, tagCounts, isLoading: !isLoaded };
  }, [notes, isLoaded]);
}
