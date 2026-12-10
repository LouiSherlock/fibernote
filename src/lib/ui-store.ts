import { create } from "zustand";

interface UiState {
  selectedId: string | null;
  selectedFolderId: string | null;
  selectedTagId: string | null;
  isTrashView: boolean;
  errorMessage: string | null;
  hasUnsavedChanges: boolean;
  select: (id: string | null) => void;
  selectFolder: (id: string | null) => void;
  showTrash: () => void;
  filterByTag: (id: string | null) => void;
  setError: (message: string | null) => void;
  setUnsavedChanges: (value: boolean) => void;
  reset: () => void;
}

export const useUi = create<UiState>((set) => ({
  selectedId: null,
  selectedFolderId: null,
  selectedTagId: null,
  isTrashView: false,
  errorMessage: null,
  hasUnsavedChanges: false,
  select: (selectedId) => set({ selectedId }),
  selectFolder: (selectedFolderId) =>
    set({ selectedFolderId, selectedTagId: null, isTrashView: false }),
  showTrash: () => set({ isTrashView: true, selectedTagId: null }),
  filterByTag: (selectedTagId) =>
    set({ selectedTagId, isTrashView: false }),
  setError: (errorMessage) => set({ errorMessage }),
  setUnsavedChanges: (hasUnsavedChanges) => set({ hasUnsavedChanges }),
  reset: () =>
    set({
      selectedId: null,
      selectedFolderId: null,
      selectedTagId: null,
      isTrashView: false,
      errorMessage: null,
      hasUnsavedChanges: false,
    }),
}));
