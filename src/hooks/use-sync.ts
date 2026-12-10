"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  filter,
  fromEvent,
  merge,
  Subject,
  takeUntil,
  timer,
} from "rxjs";
import { cancelScheduledSync, syncNow } from "@/lib/sync-engine";
import { useSyncStatus } from "@/lib/ui-store";

export function useSync(enabled = true) {
  const router = useRouter();

  useEffect(() => {
    if (!enabled) return;

    const destroy$ = new Subject<void>();
    const onUnauthorized = () => router.replace("/login");

    const visibility$ = fromEvent(document, "visibilitychange").pipe(
      filter(() => document.visibilityState === "visible"),
    );
    const online$ = fromEvent(window, "online");
    const heartbeat$ = timer(0, 30_000);

    const subscription = merge(heartbeat$, online$, visibility$)
      .pipe(takeUntil(destroy$))
      .subscribe(() => {
        void syncNow();
      });
    const offlineSubscription = fromEvent(window, "offline")
      .pipe(takeUntil(destroy$))
      .subscribe(() => {
        useSyncStatus.getState().set("offline");
      });

    window.addEventListener("cloud-notes:unauthorized", onUnauthorized);

    return () => {
      destroy$.next();
      destroy$.complete();
      subscription.unsubscribe();
      offlineSubscription.unsubscribe();
      cancelScheduledSync();
      window.removeEventListener("cloud-notes:unauthorized", onUnauthorized);
    };
  }, [enabled, router]);
}
