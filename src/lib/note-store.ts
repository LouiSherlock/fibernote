import { apiFormRequest, apiRequest } from "@/lib/api-client";
import {
  invalidateWorkspace,
  patchNote,
  removeAllNoteCaches,
  removeNoteCache,
  removeNoteCaches,
} from "@/lib/workspace-query";
import type { Note, NotePatch } from "@/lib/workspace-types";

export interface ParsedImportFile {
  title: string;
  content: string;
}

// File conversion runs on the server (Word needs mammoth + turndown).
export async function parseImportFile(file: File) {
  const formData = new FormData();
  formData.append("file", file);
  return apiFormRequest<ParsedImportFile>("/api/notes/import", formData);
}

export async function createNote(folderId: string) {
  const note = await apiRequest<Note>("/api/notes", {
    method: "POST",
    body: { folderId, title: "", content: "", tagIds: [] },
  });
  patchNote(note);
  return note.id;
}

/** Creates a note with its full body in one request (used by imports). */
export async function createFullNote(input: {
  folderId: string;
  title: string;
  content: string;
  tagIds?: string[];
}) {
  const note = await apiRequest<Note>("/api/notes", {
    method: "POST",
    body: {
      folderId: input.folderId,
      title: input.title,
      content: input.content,
      tagIds: input.tagIds ?? [],
    },
  });
  patchNote(note);
  await invalidateWorkspace();
  return note;
}

export async function saveNote(
  input: NotePatch & { id: string },
  signal?: AbortSignal,
) {
  const { id, ...patch } = input;
  return apiRequest<Note>(`/api/notes/${id}`, {
    method: "PUT",
    body: patch,
    signal,
  });
}

export async function deleteNote(id: string, signal?: AbortSignal) {
  await apiRequest(`/api/notes/${id}`, { method: "DELETE", signal });
  removeNoteCache(id);
  await invalidateWorkspace();
}

export async function deleteNotes(ids: string[]) {
  if (ids.length === 0) return;
  await apiRequest("/api/notes/batch-delete", {
    method: "POST",
    body: { ids },
  });
  removeNoteCaches(ids);
  await invalidateWorkspace();
}

export async function restoreNote(id: string) {
  await apiRequest(`/api/notes/${id}/restore`, { method: "POST" });
  await invalidateWorkspace();
}

export interface RestoreTrashResult {
  restored: number;
  notes: { noteId: string; title: string }[];
}

async function requestRestoreTrash(
  noteIds?: string[],
  signal?: AbortSignal,
) {
  const result = await apiRequest<RestoreTrashResult>("/api/trash/restore", {
    method: "POST",
    signal,
    ...(noteIds ? { body: { noteIds } } : {}),
  });
  await invalidateWorkspace();
  return result;
}

export async function restoreTrash(signal?: AbortSignal) {
  return requestRestoreTrash(undefined, signal);
}

export async function restoreTrashNotes(
  noteIds: string[],
  signal?: AbortSignal,
) {
  return requestRestoreTrash(noteIds, signal);
}

export async function permanentlyDeleteNote(id: string) {
  await apiRequest(`/api/notes/${id}/purge`, { method: "POST" });
  removeNoteCache(id);
  await invalidateWorkspace();
}

export async function emptyTrash() {
  await apiRequest("/api/trash/empty", { method: "POST" });
  removeAllNoteCaches();
  await invalidateWorkspace();
}
