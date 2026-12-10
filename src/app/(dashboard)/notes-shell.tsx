import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { NotesWorkspace } from "@/components/notes/notes-workspace";
import { auth } from "@/lib/auth";

export const instant = false;

interface NotesShellProps {
  folderId?: string;
  noteId?: string;
  tagId?: string;
  trash?: boolean;
}

export async function NotesShell({
  folderId,
  noteId,
  tagId,
  trash = false,
}: NotesShellProps) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");
  return (
    <NotesWorkspace
      accountId={session.user.id}
      accountName={session.user.name || "我的账号"}
      accountEmail={session.user.email}
      initialFolderId={folderId ?? null}
      initialNoteId={noteId ?? null}
      initialTagId={tagId ?? null}
      initialTrash={trash}
    />
  );
}
