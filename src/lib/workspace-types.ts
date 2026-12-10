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

export interface Note {
  id: string;
  ownerId: string;
  accessRole: NoteRole;
  folderId: string;
  title: string;
  content: string;
  tagIds: string[];
  deletedAt: string | null;
  updatedAt: string;
}

export interface Workspace {
  folders: Folder[];
  tags: Tag[];
  notes: Note[];
}

export interface NotePatch {
  folderId?: string;
  title?: string;
  content?: string;
  tagIds?: string[];
}
