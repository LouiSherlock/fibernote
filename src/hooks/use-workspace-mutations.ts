"use client";

import { useMutation } from "@tanstack/react-query";
import {
  createFolder,
  deleteFolder,
  moveNoteToFolder,
  moveNotesToFolder,
  renameFolder,
} from "@/lib/folder-store";
import {
  createNote,
  deleteNote,
  deleteNotes,
  emptyTrash,
  permanentlyDeleteNote,
  restoreNote,
  saveNote,
} from "@/lib/note-store";
import { createTag, deleteTag, saveTag } from "@/lib/tag-store";
import type { NotePatch } from "@/lib/workspace-types";

export function useCreateNoteMutation() {
  return useMutation({ mutationFn: (folderId: string) => createNote(folderId) });
}

export function useSaveNoteMutation(noteId: string) {
  return useMutation({
    mutationKey: ["note", "save"],
    scope: { id: `note:${noteId}` },
    mutationFn: ({ id, patch }: { id: string; patch: NotePatch }) =>
      saveNote({ id, ...patch }),
  });
}

export function useDeleteNoteMutation() {
  return useMutation({ mutationFn: (id: string) => deleteNote(id) });
}

export function useDeleteNotesMutation() {
  return useMutation({ mutationFn: (ids: string[]) => deleteNotes(ids) });
}

export function useRestoreNoteMutation() {
  return useMutation({ mutationFn: (id: string) => restoreNote(id) });
}

export function usePurgeNoteMutation() {
  return useMutation({ mutationFn: (id: string) => permanentlyDeleteNote(id) });
}

export function useEmptyTrashMutation() {
  return useMutation({ mutationFn: emptyTrash });
}

export function useCreateFolderMutation() {
  return useMutation({ mutationFn: (name: string) => createFolder(name) });
}

export function useRenameFolderMutation(folderId: string) {
  return useMutation({
    scope: { id: `folder:${folderId}` },
    mutationFn: ({ id, name }: { id: string; name: string }) =>
      renameFolder(id, name),
  });
}

export function useDeleteFolderMutation() {
  return useMutation({ mutationFn: (id: string) => deleteFolder(id) });
}

export function useMoveNoteMutation() {
  return useMutation({
    mutationFn: ({ noteId, folderId }: { noteId: string; folderId: string }) =>
      moveNoteToFolder(noteId, folderId),
  });
}

export function useMoveNotesMutation() {
  return useMutation({
    mutationFn: ({ ids, folderId }: { ids: string[]; folderId: string }) =>
      moveNotesToFolder(ids, folderId),
  });
}

export function useCreateTagMutation() {
  return useMutation({ mutationFn: (name: string) => createTag(name) });
}

export function useSaveTagMutation(tagId: string) {
  return useMutation({
    scope: { id: `tag:${tagId}` },
    mutationFn: (input: { id: string; name: string }) => saveTag(input),
  });
}

export function useDeleteTagMutation() {
  return useMutation({ mutationFn: (id: string) => deleteTag(id) });
}
