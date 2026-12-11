"use client";

import { authClient } from "@/lib/auth-client";
import { getBrowserQueryClient } from "@/lib/query-client";
import { useUi } from "@/lib/ui-store";
import { workspaceKey } from "@/lib/workspace-query";

export async function logout() {
  const result = await authClient.signOut();
  if (result.error) {
    throw new Error(result.error.message ?? "退出登录失败。");
  }
  // Drop the cached workspace so the next account never sees this one's notes.
  getBrowserQueryClient().removeQueries({ queryKey: workspaceKey });
  useUi.getState().reset();
  return true;
}
