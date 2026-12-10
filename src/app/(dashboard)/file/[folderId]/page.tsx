import { NotesShell } from "../../notes-shell";

export const instant = false;

export default async function FolderPage({
  params,
}: {
  params: Promise<{ folderId: string }>;
}) {
  const { folderId } = await params;
  return <NotesShell folderId={folderId} />;
}
