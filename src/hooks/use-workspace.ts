"use client";

import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/api-client";
import { workspaceKey } from "@/lib/workspace-query";
import type { Workspace } from "@/lib/workspace-types";

export function useWorkspaceQuery() {
  return useQuery({
    queryKey: workspaceKey,
    queryFn: () => apiRequest<Workspace>("/api/workspace"),
  });
}

export interface WorkspaceQueryStatus {
  error: Error | null;
  isRetrying: boolean;
  retry: () => void;
}

export function useWorkspaceStatus(): WorkspaceQueryStatus {
  const query = useWorkspaceQuery();
  return {
    error: query.error,
    isRetrying: query.isFetching,
    retry: () => {
      void query.refetch();
    },
  };
}
