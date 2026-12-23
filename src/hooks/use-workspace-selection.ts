"use client";

import { useEffect } from "react";
import type { MutableRefObject } from "react";
import type { useRouter } from "next/navigation";
import { useUi } from "@/lib/ui-store";
import {
  ALL_NOTES_FOLDER_ID,
  type Folder,
  type NoteListItem,
} from "@/lib/workspace-types";
import {
  allNotesPath,
  folderPath,
  type WorkspaceRoute,
  tagPath,
} from "@/components/notes/workspace-routing";

interface UseWorkspaceSelectionOptions {
  route: WorkspaceRoute;
  pathname: string;
  router: ReturnType<typeof useRouter>;
  folders: Folder[];
  defaultFolder: Folder | undefined;
  notes: NoteListItem[];
  isLoading: boolean;
  isPlaceholderData?: boolean;
  hasError?: boolean;
  isNarrow: boolean;
  isTrashView: boolean;
  selectedFolderId: string | null;
  selectedTagId: string | null;
  selectedId: string | null;
  activeFolderId: string | null;
  activeTagId: string | null;
  search: string;
  pendingSelection: MutableRefObject<string | null>;
  select: (id: string | null) => void;
  selectFolder: (id: string | null) => void;
}

export function useWorkspaceSelection({
  route,
  pathname,
  router,
  folders,
  defaultFolder,
  notes,
  isLoading,
  isPlaceholderData = false,
  hasError = false,
  isNarrow,
  isTrashView,
  selectedFolderId,
  selectedTagId,
  selectedId,
  activeFolderId,
  activeTagId,
  search,
  pendingSelection: pendingSelectionRef,
  select,
  selectFolder,
}: UseWorkspaceSelectionOptions) {
  const {
    isAllNotes: routeIsAllNotes,
    folderId: routeFolderId,
    tagId: routeTagId,
    noteId: routeNoteId,
    isTrash: routeIsTrash,
  } = route;

  // The URL is the source of truth when the page is opened or refreshed.
  useEffect(() => {
    const ui = useUi.getState();
    if (routeIsTrash) {
      ui.showTrash();
      ui.select(null);
      return;
    }
    if (routeTagId) {
      ui.filterByTag(routeTagId);
      ui.select(routeNoteId);
      return;
    }
    if (routeIsAllNotes) {
      ui.selectFolder(ALL_NOTES_FOLDER_ID);
      ui.select(routeNoteId);
      return;
    }
    ui.selectFolder(routeFolderId);
    ui.select(routeNoteId);
  }, [routeFolderId, routeIsAllNotes, routeNoteId, routeTagId, routeIsTrash]);

  useEffect(() => {
    // A valid URL selection is authoritative. On initial mount this effect can
    // run in the same commit as the URL -> UI effect, before Zustand has
    // reflected that selection; do not overwrite it with the default folder.
    if (
      routeIsTrash ||
      isTrashView ||
      routeTagId ||
      selectedTagId ||
      routeIsAllNotes ||
      (routeFolderId && folders.some((folder) => folder.id === routeFolderId)) ||
      !defaultFolder
    ) {
      return;
    }
    if (
      selectedFolderId !== ALL_NOTES_FOLDER_ID &&
      !folders.some((folder) => folder.id === selectedFolderId)
    ) {
      selectFolder(defaultFolder.id);
    }
  }, [
    defaultFolder,
    folders,
    isTrashView,
    routeFolderId,
    routeIsAllNotes,
    routeIsTrash,
    routeTagId,
    selectFolder,
    selectedFolderId,
    selectedTagId,
  ]);

  // Desktop keeps a note open automatically; phones stay on the list until the
  // reader chooses one.
  useEffect(() => {
    if (isLoading || hasError || isPlaceholderData) return;
    // Let the URL -> UI effect apply a bookmarked selection before automatic
    // desktop selection considers opening the first list item.
    if (routeNoteId && selectedId !== routeNoteId) return;
    if (routeIsTrash || isTrashView) {
      if (selectedId) select(null);
      return;
    }
    const selectionExists = notes.some((note) => note.id === selectedId);
    const listPath = activeTagId
      ? tagPath(activeTagId)
      : activeFolderId
        ? folderPath(activeFolderId)
        : "/notes";
    if (pendingSelectionRef.current) {
      if (!notes.some((note) => note.id === pendingSelectionRef.current)) return;
      pendingSelectionRef.current = null;
      return;
    }
    if (isNarrow) {
      if (selectedId && !selectionExists) {
        select(null);
        if (routeNoteId) router.replace(listPath);
      }
      return;
    }
    // Desktop keeps the editor open while the user searches the list, so
    // typing a query never unmounts the note being written.
    if (search.trim()) return;
    if (selectionExists) return;
    // Never replace an open note's selection automatically while unsaved
    // changes exist; explicit navigation goes through confirmLeaveEditor.
    if (selectedId && useUi.getState().hasUnsavedChanges) return;
    const nextNoteId = notes[0]?.id ?? null;
    select(nextNoteId);
    const nextPath = nextNoteId
      ? activeTagId
        ? tagPath(activeTagId, nextNoteId)
        : activeFolderId
          ? folderPath(activeFolderId, nextNoteId)
          : allNotesPath(nextNoteId)
      : listPath;
    if (pathname !== nextPath) router.replace(nextPath);
  }, [
    activeFolderId,
    activeTagId,
    hasError,
    isLoading,
    isPlaceholderData,
    isNarrow,
    isTrashView,
    notes,
    pathname,
    pendingSelectionRef,
    routeIsTrash,
    routeNoteId,
    router,
    search,
    select,
    selectedId,
  ]);
}
