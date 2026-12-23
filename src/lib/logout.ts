"use client";

import { authClient } from "@/lib/auth-client";
import { clearAllStashedDrafts } from "@/lib/draft-session-store";
import { getBrowserQueryClient } from "@/lib/query-client";
import { useUi } from "@/lib/ui-store";

/** Clears cached private data, stashed drafts and UI selection for this browser. */
export async function clearLocalSessionData() {
  const client = getBrowserQueryClient();
  await client.cancelQueries();
  client.clear();
  clearAllStashedDrafts();
  useUi.getState().reset();
}

export async function logout() {
  const result = await authClient.signOut();
  if (result.error) {
    throw new Error(result.error.message ?? "退出登录失败。");
  }
  await clearLocalSessionData();
  return true;
}
