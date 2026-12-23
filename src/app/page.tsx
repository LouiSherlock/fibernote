import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { redirectToDefaultFolder } from "@/lib/default-folder-route";

export const instant = false;

export default async function Home() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/auth/sign-in");
  await redirectToDefaultFolder(session.user.id);
}
