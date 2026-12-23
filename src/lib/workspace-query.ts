import { apiRequest } from "@/lib/api-client";
import { getBrowserQueryClient } from "@/lib/query-client";
import type {
  Note,
  NoteListItem,
  NoteSummary,
  Workspace,
} from "@/lib/workspace-types";

export const workspaceKey = ["workspace"] as const;
export const noteKey = (id: string) => ["note", id] as const;
export const noteListKey = (filters: {
  folderId: string | null;
  tagId: string | null;
  trash: boolean;
  query: string;
}) => ["notes", "list", filters] as const;

export function summaryOf(note: Note): NoteSummary {
  return {
    id: note.id,
    folderId: note.folderId,
    title: note.title,
    preview: note.preview,
    tagIds: note.tagIds,
    isPinned: note.isPinned,
    deletedAt: note.deletedAt,
    updatedAt: note.updatedAt,
  };
}

export function fetchNote(id: string, signal?: AbortSignal) {
  return apiRequest<Note>(`/api/notes/${id}`, { signal });
}

export function prefetchNote(id: string) {
  return getBrowserQueryClient().prefetchQuery({
    queryKey: noteKey(id),
    queryFn: () => fetchNote(id),
  });
}

// Writes that already return the changed entity patch the cache directly, so
// editing a note does not refetch the whole workspace on every save.
export function patchWorkspace(
  updater: (workspace: Workspace) => Workspace,
) {
  getBrowserQueryClient().setQueryData<Workspace>(workspaceKey, (current) =>
    current ? updater(current) : current,
  );
}

// Keeps the list summary and the cached body of a note in step with a write.
export function patchNote(note: Note) {
  const client = getBrowserQueryClient();
  const previous = client.getQueryData<Note>(noteKey(note.id));
  // Ignore stale write responses so an older in-flight request cannot roll
  // back newer cached content in the detail view.
  if (previous && previous.updatedAt > note.updatedAt) return;
  client.setQueryData(noteKey(note.id), note);

  const summary = summaryOf(note);
  for (const [key, current] of client.getQueriesData<NoteListItem[]>({
    queryKey: ["notes", "list"],
  })) {
    if (!current) continue;
    const filters = key[2] as {
      folderId: string | null;
      tagId: string | null;
      trash: boolean;
      query: string;
    };
    if (filters.query) {
      // Body/title changes can change whether a server-side full-text search
      // matches. Invalidate only search lists, not every folder list.
      void client.invalidateQueries({ queryKey: key, exact: true });
      continue;
    }

    const visible = filters.trash
      ? Boolean(note.deletedAt)
      : !note.deletedAt &&
        (!filters.folderId || note.folderId === filters.folderId) &&
        (!filters.tagId || note.tagIds.includes(filters.tagId));
    const next = current.filter((entry) => entry.id !== note.id);
    if (visible) next.push(summary);
    next.sort((a, b) => {
      if (!filters.trash) {
        const pinnedDiff = Number(b.isPinned) - Number(a.isPinned);
        if (pinnedDiff !== 0) return pinnedDiff;
      }
      return b.updatedAt.localeCompare(a.updatedAt);
    });
    client.setQueryData(key, next);
  }

  const changedStats =
    !previous ||
    previous.folderId !== note.folderId ||
    previous.deletedAt !== note.deletedAt ||
    previous.tagIds.length !== note.tagIds.length ||
    previous.tagIds.some((id, index) => id !== note.tagIds[index]);
  if (changedStats) void client.invalidateQueries({ queryKey: workspaceKey });
}

// Structural changes (deleting a folder moves notes, deleting a tag edits notes)
// touch many rows, so they refetch instead of trying to mirror the server.
export function invalidateWorkspace() {
  const client = getBrowserQueryClient();
  return Promise.all([
    client.invalidateQueries({ queryKey: workspaceKey }),
    client.invalidateQueries({ queryKey: ["notes", "list"] }),
  ]).then(() => undefined);
}

export function removeNoteCache(id: string) {
  const client = getBrowserQueryClient();
  client.removeQueries({ queryKey: noteKey(id) });
}

export function removeNoteCaches(ids: string[]) {
  if (ids.length === 0) return;
  const client = getBrowserQueryClient();
  for (const id of ids) client.removeQueries({ queryKey: noteKey(id) });
}

export function removeAllNoteCaches() {
  getBrowserQueryClient().removeQueries({ queryKey: ["note"] });
}
