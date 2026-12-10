import { NotesShell } from "../../../../notes-shell";

export const instant = false;

export default async function FolderNotePage({
  params,
}: {
  params: Promise<{ folderId: string; noteId: string }>;
}) {
  const { folderId, noteId } = await params;
  return <NotesShell folderId={folderId} noteId={noteId} />;
}
