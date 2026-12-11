export type NoteRole = "owner" | "editor" | "viewer";

export interface Folder {
  id: string;
  name: string;
  isDefault: boolean;
}

export interface Tag {
  id: string;
  name: string;
  color: string | null;
}

// What the list needs. The body is loaded separately when a note is opened.
export interface NoteSummary {
  id: string;
  ownerId: string;
  accessRole: NoteRole;
  folderId: string;
  title: string;
  preview: string;
  tagIds: string[];
  deletedAt: string | null;
  updatedAt: string;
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
}
