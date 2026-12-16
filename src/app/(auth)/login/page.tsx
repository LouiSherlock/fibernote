import { headers } from "next/headers";
import { LoginView } from "@/components/forms/login-view";
import { auth } from "@/lib/auth";
import { redirectToDefaultFolder } from "@/lib/default-folder-route";

export const instant = false;

export default async function LoginPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (session) await redirectToDefaultFolder(session.user.id);

  return <LoginView />;
}
