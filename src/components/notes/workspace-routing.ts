export interface WorkspaceRoute {
  isAllNotes: boolean;
  folderId: string | null;
  tagId: string | null;
  noteId: string | null;
  isTrash: boolean;
}

export function parseWorkspaceRoute(pathname: string): WorkspaceRoute {
  const segments = pathname.split("/").filter(Boolean);

  return {
    isAllNotes: segments[0] === "notes",
    folderId: segments[0] === "file" ? (segments[1] ?? null) : null,
    tagId: segments[0] === "tag" ? (segments[1] ?? null) : null,
    noteId: segments.includes("note")
      ? (segments[segments.indexOf("note") + 1] ?? null)
      : null,
    isTrash: segments[0] === "trash",
  };
}

export function folderPath(folderId: string, noteId?: string | null) {
  return noteId
    ? `/file/${folderId}/note/${noteId}`
    : `/file/${folderId}`;
}

export function allNotesPath(noteId?: string | null) {
  return noteId ? `/notes/note/${noteId}` : "/notes";
}

export function tagPath(tagId: string, noteId?: string | null) {
  return noteId ? `/tag/${tagId}/note/${noteId}` : `/tag/${tagId}`;
}
