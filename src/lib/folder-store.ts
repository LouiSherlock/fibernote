import { apiRequest } from "@/lib/api-client";
import { refreshWorkspace } from "@/lib/workspace-store";
import type { Folder, Note } from "@/lib/workspace-types";

export async function createFolder(name: string) {
  const folder = await apiRequest<Folder>("/api/folders", {
    method: "POST",
    body: { name },
  });
  await refreshWorkspace();
  return folder;
}

export async function renameFolder(id: string, name: string) {
  await apiRequest(`/api/folders/${id}`, { method: "PATCH", body: { name } });
  await refreshWorkspace();
}

export async function deleteFolder(id: string) {
  await apiRequest(`/api/folders/${id}`, { method: "DELETE" });
  await refreshWorkspace();
}

export async function moveNoteToFolder(noteId: string, folderId: string) {
  await apiRequest<Note>(`/api/notes/${noteId}`, {
    method: "PUT",
    body: { folderId },
  });
  await refreshWorkspace();
}
