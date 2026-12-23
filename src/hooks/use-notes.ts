"use client";

import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/api-client";
import { useWorkspaceQuery } from "@/hooks/use-workspace";
import { fetchNote, noteKey, noteListKey } from "@/lib/workspace-query";
import type {
  Folder,
  Note,
  NoteListItem,
  Tag,
} from "@/lib/workspace-types";

const NO_FOLDERS: Folder[] = [];
const NO_TAGS: Tag[] = [];
const NO_NOTES: NoteListItem[] = [];

export interface NotesQuery {
  notes: NoteListItem[];
  isLoading: boolean;
  isPlaceholderData: boolean;
  isSearching: boolean;
  error: Error | null;
  isRetrying: boolean;
  retry: () => void;
}

const MAX_SEARCH_QUERY_CHARS = 200;

export function useNotesQuery(
  search = "",
  folderId: string | null = null,
  tagId: string | null = null,
  isTrash = false,
  enabled = true,
  searchAll = false,
): NotesQuery {
  const normalizedSearch = search.trim().slice(0, MAX_SEARCH_QUERY_CHARS);
  const deferredSearch = useDeferredValue(normalizedSearch);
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
    Boolean(normalizedSearch) &&
    (normalizedSearch !== query || result.isFetching);

  return {
    notes: result.data ?? NO_NOTES,
    isLoading: result.isLoading,
    isPlaceholderData: result.isPlaceholderData,
    isSearching: hasPendingSearch,
    error: result.error,
    isRetrying: result.isFetching,
    retry: () => {
      void result.refetch();
    },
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

export interface NoteDetailQuery {
  note: Note | undefined;
  isLoading: boolean;
  error: Error | null;
  isRetrying: boolean;
  retry: () => void;
}

// Full note body. Cached per note, so reopening a note shows it immediately.
export function useNoteDetail(id: string | null): NoteDetailQuery {
  const result = useQuery({
    queryKey: noteKey(id ?? ""),
    queryFn: () => fetchNote(id ?? ""),
    enabled: Boolean(id),
    staleTime: 30_000,
  });
  return {
    note: result.data,
    isLoading: result.isLoading,
    error: result.error,
    isRetrying: result.isFetching,
    retry: () => {
      void result.refetch();
    },
  };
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
