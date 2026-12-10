import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";

export const instant = false;

export default async function Home() {
  const session = await auth.api.getSession({ headers: await headers() });
  redirect(session ? "/notes" : "/login");
}
