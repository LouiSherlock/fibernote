import { localDb, type LocalNote, type NoteOutboxOp } from "@/lib/local-db";
import { requestSync } from "@/lib/sync-engine";

export async function enqueueNoteUpsert(note: LocalNote) {
  const operations = await localDb.outbox
    .where("noteId")
    .equals(note.id)
    .toArray();
  const pending = operations.find(
    (operation): operation is NoteOutboxOp =>
      operation.entity === "note" &&
      operation.action === "upsert" &&
      operation.inFlight === 0,
  );
  const payload = {
    folderId: note.folderId,
    title: note.title,
    content: note.content,
    contentType: "markdown" as const,
    tagIds: note.tagIds,
  };

  if (pending) {
    await localDb.outbox.update(pending.operationId, { payload });
    return;
  }

  const obsoleteDeletes = operations.filter(
    (operation) =>
      operation.entity === "note" &&
      (operation.action === "delete" || operation.action === "purge") &&
      operation.inFlight === 0,
  );
  if (obsoleteDeletes.length > 0) {
    await localDb.outbox.bulkDelete(
      obsoleteDeletes.map((operation) => operation.operationId),
    );
  }

  await localDb.outbox.add({
    operationId: crypto.randomUUID(),
    entity: "note",
    noteId: note.id,
    action: "upsert",
    baseVersion: note.version,
    payload,
    createdAt: Date.now(),
    inFlight: 0,
  });
}

export async function createNote(folderId: string) {
  const id = crypto.randomUUID();
  await saveNote({ id, folderId, title: "", content: "", tagIds: [] });
  return id;
}

export async function saveNote(input: {
  id: string;
  folderId?: string;
  title: string;
  content?: string;
  tagIds?: string[];
}) {
  await localDb.transaction(
    "rw",
    localDb.notes,
    localDb.tags,
    localDb.folders,
    localDb.meta,
    localDb.outbox,
    async () => {
      const existing = await localDb.notes.get(input.id);
      const ownerId = (await localDb.meta.get("ownerId"))?.value;
      if (!ownerId) throw new Error("请先初始化默认空间。");
      if (existing?.accessRole === "viewer") {
        throw new Error("这篇共享笔记是只读的。");
      }

      const isShared = Boolean(
        existing?.accessRole && existing.accessRole !== "owner",
      );
      const defaultFolderId = (await localDb.meta.get("defaultFolderId"))?.value;
      const folderId = isShared
        ? existing!.folderId
        : (input.folderId ?? existing?.folderId ?? defaultFolderId);
      if (!folderId) throw new Error("请先初始化默认空间。");
      const folder = await localDb.folders.get(folderId);
      if (!folder || folder.deletedAt) {
        throw new Error("目标文件夹不存在，请重新选择文件夹。");
      }

      const requestedTagIds = isShared
        ? existing!.tagIds
        : (input.tagIds ?? existing?.tagIds ?? []);

      // A tag may have been deleted on another device while this note was
      // being edited. Saving a dangling tag id would make the server reject
      // the whole note, so only active local tags are kept.
      const tags = await localDb.tags.bulkGet(requestedTagIds);
      const tagIds = requestedTagIds.filter((tagId, index) => {
        const tag = tags[index];
        return Boolean(tag && !tag.deletedAt);
      });

      const note: LocalNote = {
        id: input.id,
        ownerId: existing?.ownerId ?? ownerId,
        accessRole: existing?.accessRole ?? "owner",
        folderId,
        title: input.title.slice(0, 500),
        content: (input.content ?? existing?.content ?? "").slice(0, 1_000_000),
        contentType: "markdown",
        tagIds,
        version: existing?.version ?? 0,
        deletedAt: null,
        updatedAt: new Date().toISOString(),
      };
      await localDb.notes.put(note);
      await enqueueNoteUpsert(note);
    },
  );
  requestSync();
}

export async function deleteNote(id: string) {
  await localDb.transaction(
    "rw",
    localDb.notes,
    localDb.documents,
    localDb.outbox,
    async () => {
      const note = await localDb.notes.get(id);
      if (!note || note.deletedAt) return;
      if (note.accessRole && note.accessRole !== "owner") {
        throw new Error("只有笔记所有者可以删除这篇共享笔记。");
      }

      const operations = await localDb.outbox
        .where("noteId")
        .equals(id)
        .toArray();
      const pending = operations.filter(
        (operation) => operation.inFlight === 0,
      );
      if (pending.length > 0) {
        await localDb.outbox.bulkDelete(
          pending.map((operation) => operation.operationId),
        );
      }

      const now = new Date().toISOString();
      await localDb.notes.update(id, { deletedAt: now, updatedAt: now });
      if (
        note.version === 0 &&
        operations.every((operation) => operation.inFlight === 0)
      ) {
        await localDb.documents.delete(id);
        return;
      }

      await localDb.outbox.add({
        operationId: crypto.randomUUID(),
        entity: "note",
        noteId: id,
        action: "delete",
        baseVersion: note.version,
        createdAt: Date.now(),
        inFlight: 0,
      });
    },
  );
  requestSync();
}

export async function restoreNote(id: string) {
  await localDb.transaction(
    "rw",
    localDb.notes,
    localDb.folders,
    localDb.tags,
    localDb.meta,
    localDb.outbox,
    async () => {
      const note = await localDb.notes.get(id);
      if (!note?.deletedAt) return;
      if (note.accessRole && note.accessRole !== "owner") {
        throw new Error("只有笔记所有者可以恢复这篇共享笔记。");
      }

      const operations = await localDb.outbox
        .where("noteId")
        .equals(note.id)
        .toArray();
      if (
        operations.some(
          (operation) =>
            operation.entity === "note" &&
            operation.action === "purge" &&
            operation.inFlight === 1,
        )
      ) {
        throw new Error("永久删除正在同步，无法恢复这篇笔记。");
      }

      const defaultFolderId = (await localDb.meta.get("defaultFolderId"))?.value;
      const originalFolder = await localDb.folders.get(note.folderId);
      const folderId =
        originalFolder && !originalFolder.deletedAt
          ? originalFolder.id
          : defaultFolderId;
      if (!folderId) throw new Error("找不到可恢复笔记的文件夹。");
      const tags = await localDb.tags.bulkGet(note.tagIds);
      const tagIds = note.tagIds.filter((_, index) => {
        const tag = tags[index];
        return Boolean(tag && !tag.deletedAt);
      });

      const restored = {
        ...note,
        folderId,
        tagIds,
        deletedAt: null,
        purgePending: false,
        updatedAt: new Date().toISOString(),
      };
      const pendingPurges = operations.filter(
        (operation) =>
          operation.entity === "note" &&
          operation.action === "purge" &&
          operation.inFlight === 0,
      );
      if (pendingPurges.length > 0) {
        await localDb.outbox.bulkDelete(
          pendingPurges.map((operation) => operation.operationId),
        );
      }
      await localDb.notes.put(restored);
      await enqueueNoteUpsert(restored);
    },
  );
  requestSync();
}

async function enqueueNotePurge(note: LocalNote) {
  const operations = await localDb.outbox
    .where("noteId")
    .equals(note.id)
    .toArray();
  if (
    operations.some(
      (operation) =>
        operation.entity === "note" &&
        operation.action === "purge",
    )
  ) {
    return;
  }

  const pending = operations.filter((operation) => operation.inFlight === 0);
  if (pending.length > 0) {
    await localDb.outbox.bulkDelete(
      pending.map((operation) => operation.operationId),
    );
  }

  if (
    note.version === 0 &&
    operations.every((operation) => operation.inFlight === 0)
  ) {
    await localDb.documents.delete(note.id);
    await localDb.notes.delete(note.id);
    return;
  }

  await localDb.outbox.add({
    operationId: crypto.randomUUID(),
    entity: "note",
    noteId: note.id,
    action: "purge",
    baseVersion: note.version,
    createdAt: Date.now(),
    inFlight: 0,
  });
  await localDb.notes.update(note.id, { purgePending: true });
}

export async function permanentlyDeleteNote(id: string) {
  await localDb.transaction(
    "rw",
    localDb.notes,
    localDb.documents,
    localDb.outbox,
    async () => {
      const note = await localDb.notes.get(id);
      if (!note?.deletedAt) throw new Error("只能永久删除回收站中的笔记。");
      if (note.accessRole && note.accessRole !== "owner") {
        throw new Error("只有笔记所有者可以永久删除这篇共享笔记。");
      }
      await enqueueNotePurge(note);
    },
  );
  requestSync();
}

export async function emptyTrash() {
  await localDb.transaction(
    "rw",
    localDb.notes,
    localDb.documents,
    localDb.outbox,
    async () => {
      const trashedNotes = (await localDb.notes.toArray()).filter(
        (note) =>
          note.deletedAt &&
          (!note.accessRole || note.accessRole === "owner"),
      );
      for (const note of trashedNotes) {
        await enqueueNotePurge(note);
      }
    },
  );
  requestSync();
}
