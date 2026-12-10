import { create } from "zustand";

export type SyncStatus = "idle" | "syncing" | "error" | "offline";

interface UiState {
  selectedId: string | null;
  selectedFolderId: string | null;
  selectedTagId: string | null;
  isTrashView: boolean;
  errorMessage: string | null;
  select: (id: string | null) => void;
  selectFolder: (id: string | null) => void;
  showTrash: () => void;
  filterByTag: (id: string | null) => void;
  setError: (message: string | null) => void;
  reset: () => void;
}

interface SyncState {
  status: SyncStatus;
  lastSyncedAt: string | null;
  lastError: string | null;
  set: (status: SyncStatus, error?: string | null) => void;
  markSynced: () => void;
}

export const useSyncStatus = create<SyncState>((set) => ({
  status: "idle",
  lastSyncedAt: null,
  lastError: null,
  set: (status, error = null) => set({ status, lastError: error }),
  markSynced: () =>
    set({
      status: "idle",
      lastSyncedAt: new Date().toISOString(),
      lastError: null,
    }),
}));

export const useUi = create<UiState>((set) => ({
  selectedId: null,
  selectedFolderId: null,
  selectedTagId: null,
  isTrashView: false,
  errorMessage: null,
  select: (selectedId) => set({ selectedId }),
  selectFolder: (selectedFolderId) =>
    set({ selectedFolderId, selectedTagId: null, isTrashView: false }),
  showTrash: () => set({ isTrashView: true, selectedTagId: null }),
  filterByTag: (selectedTagId) =>
    set({ selectedTagId, isTrashView: false }),
  setError: (errorMessage) => set({ errorMessage }),
  reset: () =>
    set({
      selectedId: null,
      selectedFolderId: null,
      selectedTagId: null,
      isTrashView: false,
      errorMessage: null,
    }),
}));
