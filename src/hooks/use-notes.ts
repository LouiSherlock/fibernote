"use client";

import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/api-client";
import { useWorkspaceQuery } from "@/hooks/use-workspace";
import { fetchNote, noteKey, noteListKey } from "@/lib/workspace-query";
import type { Folder, NoteListItem, Tag } from "@/lib/workspace-types";

const NO_FOLDERS: Folder[] = [];
const NO_TAGS: Tag[] = [];
const NO_NOTES: NoteListItem[] = [];

export interface NotesQuery {
  notes: NoteListItem[];
  isLoading: boolean;
  isSearching: boolean;
}

export function useNotesQuery(
  search = "",
  folderId: string | null = null,
  tagId: string | null = null,
  isTrash = false,
  enabled = true,
  searchAll = false,
): NotesQuery {
  const deferredSearch = useDeferredValue(search.trim());
  // Debounce server search so typing a phrase issues one request rather than
  // one request per character. Filter changes get their own cached list key.
  const [query, setQuery] = useState(deferredSearch);
  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(deferredSearch), 250);
    return () => window.clearTimeout(timer);
  }, [deferredSearch]);

  const effectiveFolderId = query && searchAll ? null : folderId;
  const effectiveTagId = query && searchAll ? null : tagId;
  const filters = {
    folderId: effectiveFolderId,
    tagId: effectiveTagId,
    trash: isTrash,
    query,
  };
  const result = useQuery({
    queryKey: noteListKey(filters),
    enabled,
    placeholderData: keepPreviousData,
    queryFn: () => {
      const params = new URLSearchParams();
      if (effectiveFolderId && !isTrash) params.set("folderId", effectiveFolderId);
      if (effectiveTagId && !isTrash) params.set("tagId", effectiveTagId);
      if (isTrash) params.set("trash", "true");
      if (query) params.set("q", query);
      const suffix = params.size > 0 ? `?${params.toString()}` : "";
      return apiRequest<NoteListItem[]>(`/api/notes${suffix}`);
    },
    staleTime: 30_000,
  });

  const hasPendingSearch =
    Boolean(search.trim()) && (search.trim() !== query || result.isFetching);

  return {
    notes: result.data ?? NO_NOTES,
    isLoading: result.isPending && !result.isPlaceholderData,
    isSearching: hasPendingSearch,
  };
}

export function useFolders(): Folder[] {
  const { data } = useWorkspaceQuery();
  const folders = data?.folders ?? NO_FOLDERS;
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

// Full note body. Cached per note, so reopening a note shows it immediately.
export function useNoteDetail(id: string | null) {
  const { data } = useQuery({
    queryKey: noteKey(id ?? ""),
    queryFn: () => fetchNote(id ?? ""),
    enabled: Boolean(id),
    staleTime: 30_000,
  });
  return data;
}

export function useTags(): Tag[] {
  const { data } = useWorkspaceQuery();
  const tags = data?.tags ?? NO_TAGS;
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
  const { data, isPending } = useWorkspaceQuery();
  return {
    total: data?.stats.total ?? 0,
    trashTotal: data?.stats.trashTotal ?? 0,
    folderCounts: data?.stats.folderCounts ?? {},
    tagCounts: data?.stats.tagCounts ?? {},
    isLoading: isPending,
  };
}
