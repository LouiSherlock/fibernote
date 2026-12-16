import { redirect } from "next/navigation";
import { ensureDefaultFolder } from "@/lib/workspace-server";

/** Sends a signed-in user to their default notebook folder. */
export async function redirectToDefaultFolder(userId: string): Promise<never> {
  const folder = await ensureDefaultFolder(userId);
  redirect(`/file/${folder.id}`);
}
