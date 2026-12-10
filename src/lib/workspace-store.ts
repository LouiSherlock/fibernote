import { create } from "zustand";
import { apiRequest } from "@/lib/api-client";
import type { Workspace } from "@/lib/workspace-types";

interface WorkspaceState extends Workspace {
  isLoaded: boolean;
}

export const useWorkspace = create<WorkspaceState>(() => ({
  folders: [],
  tags: [],
  notes: [],
  isLoaded: false,
}));

export async function refreshWorkspace() {
  const data = await apiRequest<Workspace>("/api/workspace");
  useWorkspace.setState({ ...data, isLoaded: true });
}
