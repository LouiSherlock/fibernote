"use client";

import { authClient } from "@/lib/auth-client";
import { useUi } from "@/lib/ui-store";
import { useWorkspace } from "@/lib/workspace-store";

export async function logout() {
  const result = await authClient.signOut();
  if (result.error) {
    throw new Error(result.error.message ?? "退出登录失败。");
  }
  useWorkspace.setState({ folders: [], tags: [], notes: [], isLoaded: false });
  useUi.getState().reset();
  return true;
}
