import { apiRequest } from "@/lib/api-client";
import {
  invalidateWorkspace,
  patchNote,
  patchWorkspace,
  removeNoteCaches,
} from "@/lib/workspace-query";
import type { Folder, Note } from "@/lib/workspace-types";

export async function createFolder(name: string, signal?: AbortSignal) {
  const folder = await apiRequest<Folder>("/api/folders", {
    method: "POST",
    body: { name },
    signal,
  });
  patchWorkspace((workspace) => ({
    ...workspace,
    folders: [...workspace.folders, folder],
  }));
  return folder;
}

export async function renameFolder(
  id: string,
  name: string,
  signal?: AbortSignal,
) {
  await apiRequest(`/api/folders/${id}`, {
    method: "PATCH",
    body: { name },
    signal,
  });
  patchWorkspace((workspace) => ({
    ...workspace,
    folders: workspace.folders.map((folder) =>
      folder.id === id ? { ...folder, name } : folder,
    ),
  }));
}

// Deleting a folder moves its notes to the default folder on the server.
export async function deleteFolder(id: string, signal?: AbortSignal) {
  await apiRequest(`/api/folders/${id}`, { method: "DELETE", signal });
  await invalidateWorkspace();
}

export async function moveNoteToFolder(
  noteId: string,
  folderId: string,
  signal?: AbortSignal,
) {
  const note = await apiRequest<Note>(`/api/notes/${noteId}`, {
    method: "PUT",
    body: { folderId },
    signal,
  });
  patchNote(note);
  return note;
}

export async function moveNotesToFolder(ids: string[], folderId: string) {
  if (ids.length === 0) return;
  await apiRequest("/api/notes/batch-move", {
    method: "POST",
    body: { ids, folderId },
  });
  removeNoteCaches(ids);
  await invalidateWorkspace();
}
