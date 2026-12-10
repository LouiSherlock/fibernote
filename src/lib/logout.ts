"use client";

import { authClient } from "@/lib/auth-client";
import { clearDeviceId } from "@/lib/device";
import { localDb } from "@/lib/local-db";
import { cancelScheduledSync } from "@/lib/sync-engine";
import { useSyncStatus, useUi } from "@/lib/ui-store";

/**
 * Signs out and removes this device's local copy.
 *
 * The caller is responsible for warning about unsynced changes first, so the
 * confirmation dialog never holds the sync lock while waiting for a person.
 */
export async function logout() {
  const run = async () => {
    cancelScheduledSync();
    const result = await authClient.signOut();
    if (result.error) {
      throw new Error(result.error.message ?? "退出登录失败。");
    }
    await localDb.delete();
    clearDeviceId();
    useUi.getState().reset();
    useSyncStatus.getState().set("idle");
    return true;
  };

  if (!navigator.locks) return run();

  return navigator.locks.request("cloud-notes-sync", run);
}
