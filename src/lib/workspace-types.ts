export type NoteRole = "owner" | "editor" | "viewer";

/** Virtual sidebar view that lists notes from every folder. */
export const ALL_NOTES_FOLDER_ID = "all";

export interface Folder {
  id: string;
  name: string;
  isDefault: boolean;
}

export interface Tag {
  id: string;
  name: string;
}

// List responses keep only fields used to render and operate on list rows.
export interface NoteListItem {
  id: string;
  accessRole: NoteRole;
  folderId: string;
  title: string;
  preview?: string;
  tagIds: string[];
  isPinned: boolean;
  updatedAt: string;
}

// Full summary used by note details and locally patched query caches.
export interface NoteSummary extends NoteListItem {
  ownerId: string;
  preview: string;
  tagIds: string[];
  deletedAt: string | null;
}

export interface Note extends NoteSummary {
  content: string;
}

export interface Workspace {
  folders: Folder[];
  tags: Tag[];
  stats: WorkspaceStats;
}

export interface WorkspaceStats {
  total: number;
  trashTotal: number;
  folderCounts: Record<string, number>;
  tagCounts: Record<string, number>;
}

export interface NotePatch {
  folderId?: string;
  title?: string;
  content?: string;
  tagIds?: string[];
  isPinned?: boolean;
}
