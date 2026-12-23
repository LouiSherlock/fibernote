import { apiRequest } from "@/lib/api-client";
import { invalidateWorkspace, patchWorkspace } from "@/lib/workspace-query";
import type { Tag } from "@/lib/workspace-types";

export async function createTag(name: string, signal?: AbortSignal) {
  const tag = await apiRequest<Tag>("/api/tags", {
    method: "POST",
    body: { name },
    signal,
  });
  patchWorkspace((workspace) => ({
    ...workspace,
    tags: [...workspace.tags, tag],
  }));
  return tag.id;
}

export async function saveTag(
  input: { id: string; name: string },
  signal?: AbortSignal,
) {
  await apiRequest(`/api/tags/${input.id}`, {
    method: "PATCH",
    body: { name: input.name },
    signal,
  });
  patchWorkspace((workspace) => ({
    ...workspace,
    tags: workspace.tags.map((tag) =>
      tag.id === input.id ? { ...tag, name: input.name } : tag,
    ),
  }));
}

// Deleting a tag removes it from every note on the server.
export async function deleteTag(id: string, signal?: AbortSignal) {
  await apiRequest(`/api/tags/${id}`, { method: "DELETE", signal });
  await invalidateWorkspace();
}
