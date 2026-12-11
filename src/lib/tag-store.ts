import { apiRequest } from "@/lib/api-client";
import { invalidateWorkspace, patchWorkspace } from "@/lib/workspace-query";
import type { Tag } from "@/lib/workspace-types";

export async function createTag(name: string) {
  const tag = await apiRequest<Tag>("/api/tags", {
    method: "POST",
    body: { name, color: null },
  });
  patchWorkspace((workspace) => ({
    ...workspace,
    tags: [...workspace.tags, tag],
  }));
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
  patchWorkspace((workspace) => ({
    ...workspace,
    tags: workspace.tags.map((tag) =>
      tag.id === input.id
        ? { ...tag, name: input.name, color: input.color }
        : tag,
    ),
  }));
}

// Deleting a tag removes it from every note on the server.
export async function deleteTag(id: string) {
  await apiRequest(`/api/tags/${id}`, { method: "DELETE" });
  await invalidateWorkspace();
}
