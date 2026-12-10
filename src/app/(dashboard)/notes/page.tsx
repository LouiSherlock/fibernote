import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { NotesWorkspace } from "@/components/notes/notes-workspace";
import { auth } from "@/lib/auth";

export const instant = false;

export default async function NotesPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");
  return (
    <NotesWorkspace
      accountId={session.user.id}
      accountName={session.user.name || "我的账号"}
      accountEmail={session.user.email}
    />
  );
}
