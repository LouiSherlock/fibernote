"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { syncNow } from "@/lib/sync-engine";

export function useSync(enabled = true) {
  const router = useRouter();

  useEffect(() => {
    if (!enabled) return;
    const onVisible = () => {
      if (document.visibilityState === "visible") void syncNow();
    };
    const onOnline = () => void syncNow();
    const onUnauthorized = () => router.replace("/login");

    window.addEventListener("cloud-notes:unauthorized", onUnauthorized);
    void syncNow();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onOnline);
    const intervalId = window.setInterval(() => void syncNow(), 30_000);

    return () => {
      window.removeEventListener("cloud-notes:unauthorized", onUnauthorized);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onOnline);
      window.clearInterval(intervalId);
    };
  }, [enabled, router]);
}
