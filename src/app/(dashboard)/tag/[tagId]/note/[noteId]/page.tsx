import { NotesShell } from "../../../../notes-shell";

export const instant = false;

export default async function TagNotePage({
  params,
}: {
  params: Promise<{ tagId: string; noteId: string }>;
}) {
  const { tagId, noteId } = await params;
  return <NotesShell tagId={tagId} noteId={noteId} />;
}
