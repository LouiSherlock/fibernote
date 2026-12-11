"use client";

import { QueryClientProvider } from "@tanstack/react-query";
import { useEffect, type ReactNode } from "react";
import { apiRequest } from "@/lib/api-client";
import { getBrowserQueryClient } from "@/lib/query-client";
import { workspaceKey } from "@/lib/workspace-query";
import type { Note } from "@/lib/workspace-types";

export function QueryProvider({
  accountId,
  children,
}: {
  accountId: string;
  children: ReactNode;
}) {
  const client = getBrowserQueryClient(accountId);

  useEffect(() => {
    const handleMessage = (data: {
      accountId?: string;
      noteId?: string;
      clearNotes?: boolean;
      workspaceChanged?: boolean;
      note?: Note;
    }) => {
      if (data.accountId !== accountId) return;
      if (data.workspaceChanged || !data.noteId) {
        void client.invalidateQueries({ queryKey: workspaceKey });
      }
      if (data.clearNotes) {
        client.removeQueries({ queryKey: ["note"] });
      }
      if (data.noteId) {
        if (data.note) {
          client.setQueryData(["note", data.noteId], data.note);
        } else {
          // Storage-event fallback carries only the id; refetch the body rather
          // than placing private note content in localStorage.
          void client.fetchQuery({
            queryKey: ["note", data.noteId],
            queryFn: () => apiRequest<Note>(`/api/notes/${data.noteId}`),
            staleTime: 0,
          });
        }
      }
      void client.invalidateQueries({ queryKey: ["notes", "list"] });
    };

    const channel =
      typeof BroadcastChannel === "undefined"
        ? null
        : new BroadcastChannel("fibernote-workspace-cache");
    if (channel) {
      channel.onmessage = (event: MessageEvent) =>
        handleMessage(event.data as Parameters<typeof handleMessage>[0]);
    }
    const onStorage = (event: StorageEvent) => {
      if (event.key !== "fibernote-workspace-cache" || !event.newValue) return;
      try {
        handleMessage(JSON.parse(event.newValue) as Parameters<typeof handleMessage>[0]);
      } catch {
        // Ignore invalid storage messages from extensions or other app versions.
      }
    };
    window.addEventListener("storage", onStorage);
    return () => {
      channel?.close();
      window.removeEventListener("storage", onStorage);
    };
  }, [accountId, client]);

  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
