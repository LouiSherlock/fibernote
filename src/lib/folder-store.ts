import { apiRequest } from "@/lib/api-client";
import {
  invalidateWorkspace,
  patchNote,
  patchWorkspace,
  removeNoteCaches,
} from "@/lib/workspace-query";
import type { Folder, Note } from "@/lib/workspace-types";

export async function createFolder(name: string) {
  const folder = await apiRequest<Folder>("/api/folders", {
    method: "POST",
    body: { name },
  });
  patchWorkspace((workspace) => ({
    ...workspace,
    folders: [...workspace.folders, folder],
  }));
  return folder;
}

export async function renameFolder(id: string, name: string) {
  await apiRequest(`/api/folders/${id}`, { method: "PATCH", body: { name } });
  patchWorkspace((workspace) => ({
    ...workspace,
    folders: workspace.folders.map((folder) =>
      folder.id === id ? { ...folder, name } : folder,
    ),
  }));
}

// Deleting a folder moves its notes to the default folder on the server.
export async function deleteFolder(id: string) {
  await apiRequest(`/api/folders/${id}`, { method: "DELETE" });
  await invalidateWorkspace();
}

export async function moveNoteToFolder(noteId: string, folderId: string) {
  const note = await apiRequest<Note>(`/api/notes/${noteId}`, {
    method: "PUT",
    body: { folderId },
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
