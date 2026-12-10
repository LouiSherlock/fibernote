import { apiRequest } from "@/lib/api-client";
import { refreshWorkspace } from "@/lib/workspace-store";
import type { Note, NotePatch } from "@/lib/workspace-types";

export async function createNote(folderId: string) {
  const note = await apiRequest<Note>("/api/notes", {
    method: "POST",
    body: { folderId, title: "", content: "", tagIds: [] },
  });
  await refreshWorkspace();
  return note.id;
}

export async function saveNote(input: NotePatch & { id: string }) {
  const { id, ...patch } = input;
  await apiRequest(`/api/notes/${id}`, { method: "PUT", body: patch });
  await refreshWorkspace();
}

export async function deleteNote(id: string) {
  await apiRequest(`/api/notes/${id}`, { method: "DELETE" });
  await refreshWorkspace();
}

export async function restoreNote(id: string) {
  await apiRequest(`/api/notes/${id}/restore`, { method: "POST" });
  await refreshWorkspace();
}

export async function permanentlyDeleteNote(id: string) {
  await apiRequest(`/api/notes/${id}/purge`, { method: "POST" });
  await refreshWorkspace();
}

export async function emptyTrash() {
  await apiRequest("/api/trash/empty", { method: "POST" });
  await refreshWorkspace();
}
