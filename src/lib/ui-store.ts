import { create } from "zustand";

export type SyncStatus = "idle" | "syncing" | "error" | "offline";

interface UiState {
  selectedId: string | null;
  selectedTagId: string | null;
  errorMessage: string | null;
  select: (id: string | null) => void;
  filterByTag: (id: string | null) => void;
  setError: (message: string | null) => void;
  reset: () => void;
}

interface SyncState {
  status: SyncStatus;
  lastSyncedAt: string | null;
  set: (status: SyncStatus) => void;
  markSynced: () => void;
}

export const useSyncStatus = create<SyncState>((set) => ({
  status: "idle",
  lastSyncedAt: null,
  set: (status) => set({ status }),
  markSynced: () =>
    set({ status: "idle", lastSyncedAt: new Date().toISOString() }),
}));

export const useUi = create<UiState>((set) => ({
  selectedId: null,
  selectedTagId: null,
  errorMessage: null,
  select: (selectedId) => set({ selectedId }),
  filterByTag: (selectedTagId) => set({ selectedTagId }),
  setError: (errorMessage) => set({ errorMessage }),
  reset: () =>
    set({
      selectedId: null,
      selectedTagId: null,
      errorMessage: null,
    }),
}));
