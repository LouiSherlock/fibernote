import { localDb, type LocalTag, type TagOutboxOp } from "@/lib/local-db";
import { enqueueNoteUpsert } from "@/lib/note-store";
import { requestSync } from "@/lib/sync-engine";

async function enqueueTagUpsert(tag: LocalTag) {
  const operations = await localDb.outbox
    .where("tagId")
    .equals(tag.id)
    .toArray();
  const pending = operations.find(
    (operation): operation is TagOutboxOp =>
      operation.entity === "tag" &&
      operation.action === "upsert" &&
      operation.inFlight === 0,
  );
  const payload = { name: tag.name, color: tag.color };

  if (pending) {
    await localDb.outbox.update(pending.operationId, { payload });
    return;
  }

  const obsoleteDeletes = operations.filter(
    (operation) =>
      operation.entity === "tag" &&
      operation.action === "delete" &&
      operation.inFlight === 0,
  );
  if (obsoleteDeletes.length > 0) {
    await localDb.outbox.bulkDelete(
      obsoleteDeletes.map((operation) => operation.operationId),
    );
  }

  await localDb.outbox.add({
    operationId: crypto.randomUUID(),
    entity: "tag",
    tagId: tag.id,
    action: "upsert",
    baseVersion: tag.version,
    payload,
    createdAt: Date.now(),
    inFlight: 0,
  });
}

export async function createTag(name: string) {
  const normalizedName = name.trim().replace(/\s+/g, " ");
  if (!normalizedName || normalizedName.length > 50) {
    throw new Error("标签名称需要在 1 到 50 个字符之间。");
  }

  const existingTags = await localDb.tags.toArray();
  if (
    existingTags.some(
      (tag) =>
        !tag.deletedAt &&
        tag.name.toLocaleLowerCase() === normalizedName.toLocaleLowerCase(),
    )
  ) {
    throw new Error("已有同名标签。");
  }

  const tag: LocalTag = {
    id: crypto.randomUUID(),
    name: normalizedName,
    color: null,
    version: 0,
    seq: 0,
    deletedAt: null,
    updatedAt: new Date().toISOString(),
  };
  await localDb.transaction("rw", localDb.tags, localDb.outbox, async () => {
    await localDb.tags.add(tag);
    await enqueueTagUpsert(tag);
  });
  requestSync();
  return tag.id;
}

export async function saveTag(input: {
  id: string;
  name: string;
  color: string | null;
}) {
  const normalizedName = input.name.trim().replace(/\s+/g, " ");
  if (!normalizedName || normalizedName.length > 50) {
    throw new Error("标签名称需要在 1 到 50 个字符之间。");
  }

  await localDb.transaction("rw", localDb.tags, localDb.outbox, async () => {
    const existing = await localDb.tags.get(input.id);
    if (!existing) throw new Error("找不到要更新的标签。");
    const otherTags = await localDb.tags.toArray();
    if (
      otherTags.some(
        (tag) =>
          tag.id !== input.id &&
          !tag.deletedAt &&
          tag.name.toLocaleLowerCase() === normalizedName.toLocaleLowerCase(),
      )
    ) {
      throw new Error("已有同名标签。");
    }

    const tag = {
      ...existing,
      name: normalizedName,
      color: input.color,
      updatedAt: new Date().toISOString(),
    };
    await localDb.tags.put(tag);
    await enqueueTagUpsert(tag);
  });
  requestSync();
}

export async function deleteTag(id: string) {
  await localDb.transaction(
    "rw",
    localDb.tags,
    localDb.notes,
    localDb.outbox,
    async () => {
      const tag = await localDb.tags.get(id);
      if (!tag) return;

      const operations = await localDb.outbox
        .where("tagId")
        .equals(id)
        .toArray();
      const pending = operations.filter((operation) => operation.inFlight === 0);
      if (pending.length > 0) {
        await localDb.outbox.bulkDelete(
          pending.map((operation) => operation.operationId),
        );
      }

      const linkedNotes = (await localDb.notes.toArray()).filter(
        (note) => !note.deletedAt && note.tagIds.includes(id),
      );
      for (const note of linkedNotes) {
        const updated = {
          ...note,
          tagIds: note.tagIds.filter((tagId) => tagId !== id),
          updatedAt: new Date().toISOString(),
        };
        await localDb.notes.put(updated);
        if (!note.accessRole || note.accessRole === "owner") {
          await enqueueNoteUpsert(updated);
        }
      }

      if (tag.version === 0 && operations.every((operation) => operation.inFlight === 0)) {
        await localDb.tags.delete(id);
        return;
      }

      const now = new Date().toISOString();
      await localDb.tags.update(id, { deletedAt: now, updatedAt: now });
      await localDb.outbox.add({
        operationId: crypto.randomUUID(),
        entity: "tag",
        tagId: id,
        action: "delete",
        baseVersion: tag.version,
        createdAt: Date.now(),
        inFlight: 0,
      });
    },
  );
  requestSync();
}
