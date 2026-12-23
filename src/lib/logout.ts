"use client";

import { authClient } from "@/lib/auth-client";
import { clearAllStashedDrafts } from "@/lib/draft-session-store";
import { getBrowserQueryClient } from "@/lib/query-client";
import { useUi } from "@/lib/ui-store";

export const SKIP_BEFOREUNLOAD_EVENT = "fibernote:skip-beforeunload";

let redirectingToLogin = false;

/**
 * Clears stashed drafts and selection, cancels in-flight queries, and does a
 * full-page navigation to /auth/sign-in. A hard navigation discards the in-memory
 * QueryClient (and all private cached notes) without calling clear() on active
 * queries, which would immediately refetch them and loop on 401 responses.
 */
export function redirectToLoginAfterSessionEnd() {
  if (typeof window === "undefined" || redirectingToLogin) return;
  redirectingToLogin = true;
  clearAllStashedDrafts();
  useUi.getState().reset();
  // The user already confirmed (or the session expired); suppress the extra
  // browser beforeunload prompt during this intentional navigation.
  window.dispatchEvent(new Event(SKIP_BEFOREUNLOAD_EVENT));
  getBrowserQueryClient()
    .cancelQueries()
    .catch(() => undefined);
  window.location.replace("/auth/sign-in");
}

export async function logout() {
  const result = await authClient.signOut();
  if (result.error) {
    throw new Error(result.error.message ?? "退出登录失败。");
  }
  redirectToLoginAfterSessionEnd();
  return true;
}
