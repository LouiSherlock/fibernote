import { apiRequest } from "@/lib/api-client";
import { refreshWorkspace } from "@/lib/workspace-store";
import type { Tag } from "@/lib/workspace-types";

export async function createTag(name: string) {
  const tag = await apiRequest<Tag>("/api/tags", {
    method: "POST",
    body: { name, color: null },
  });
  await refreshWorkspace();
  return tag.id;
}

export async function saveTag(input: {
  id: string;
  name: string;
  color: string | null;
}) {
  await apiRequest(`/api/tags/${input.id}`, {
    method: "PATCH",
    body: { name: input.name, color: input.color },
  });
  await refreshWorkspace();
}

export async function deleteTag(id: string) {
  await apiRequest(`/api/tags/${id}`, { method: "DELETE" });
  await refreshWorkspace();
}
