import { NotesShell } from "../../notes-shell";

export const instant = false;

export default async function TagPage({
  params,
}: {
  params: Promise<{ tagId: string }>;
}) {
  const { tagId } = await params;
  return <NotesShell tagId={tagId} />;
}
