import {
  localDb,
  type FolderOutboxOp,
  type LocalFolder,
} from "@/lib/local-db";
import { enqueueNoteUpsert } from "@/lib/note-store";
import { requestSync } from "@/lib/sync-engine";

async function enqueueFolderUpsert(folder: LocalFolder) {
  const operations = await localDb.outbox
    .where("folderId")
    .equals(folder.id)
    .toArray();
  const pending = operations.find(
    (operation): operation is FolderOutboxOp =>
      operation.entity === "folder" &&
      operation.action === "upsert" &&
      operation.inFlight === 0,
  );
  const payload = { name: folder.name, isDefault: folder.isDefault };

  if (pending) {
    await localDb.outbox.update(pending.operationId, { payload });
    return;
  }

  const obsoleteDeletes = operations.filter(
    (operation) =>
      operation.entity === "folder" &&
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
    entity: "folder",
    folderId: folder.id,
    action: "upsert",
    baseVersion: folder.version,
    payload,
    createdAt: Date.now(),
    inFlight: 0,
  });
}

async function enqueueFolderDelete(folder: LocalFolder) {
  const operations = await localDb.outbox
    .where("folderId")
    .equals(folder.id)
    .toArray();
  const pending = operations.filter((operation) => operation.inFlight === 0);
  if (pending.length > 0) {
    await localDb.outbox.bulkDelete(
      pending.map((operation) => operation.operationId),
    );
  }

  if (
    folder.version === 0 &&
    operations.every((operation) => operation.inFlight === 0)
  ) {
    await localDb.folders.delete(folder.id);
    return;
  }

  await localDb.outbox.add({
    operationId: crypto.randomUUID(),
    entity: "folder",
    folderId: folder.id,
    action: "delete",
    baseVersion: folder.version,
    createdAt: Date.now(),
    inFlight: 0,
  });
}

function normalizeFolderName(name: string) {
  const normalized = name.trim().replace(/\s+/g, " ");
  if (!normalized || normalized.length > 50) {
    throw new Error("文件夹名称需要在 1 到 50 个字符之间。");
  }
  return normalized;
}

async function findActiveFolderNamed(name: string, exceptId?: string) {
  const normalized = name.toLocaleLowerCase();
  const folders = await localDb.folders.toArray();
  return folders.find(
    (folder) =>
      folder.id !== exceptId &&
      !folder.deletedAt &&
      folder.name.toLocaleLowerCase() === normalized,
  );
}

export async function ensureDefaultFolder(accountId: string) {
  let defaultFolderId = "";
  await localDb.transaction(
    "rw",
    localDb.folders,
    localDb.notes,
    localDb.outbox,
    localDb.meta,
    async () => {
      const savedId = (await localDb.meta.get("defaultFolderId"))?.value;
      const folders = await localDb.folders.toArray();
      let folder =
        folders.find(
          (candidate) =>
            candidate.isDefault &&
            !candidate.deletedAt &&
            (!savedId || candidate.id === savedId),
        ) ??
        folders.find(
          (candidate) => candidate.isDefault && !candidate.deletedAt,
        );
      let shouldUpsert = false;

      if (!folder) {
        folder = {
          id: savedId || crypto.randomUUID(),
          name: "默认空间",
          isDefault: true,
          version: 0,
          seq: 0,
          deletedAt: null,
          updatedAt: new Date().toISOString(),
        };
        await localDb.folders.put(folder);
        shouldUpsert = true;
      } else if (folder.version === 0) {
        const pending = await localDb.outbox
          .where("folderId")
          .equals(folder.id)
          .count();
        shouldUpsert = pending === 0;
      }

      defaultFolderId = folder.id;
      await localDb.meta.put({
        key: "defaultFolderId",
        value: defaultFolderId,
      });
      await localDb.meta.put({ key: "ownerId", value: accountId });
      if (shouldUpsert) await enqueueFolderUpsert(folder);

      const foldersById = new Map(
        folders.map((candidate) => [candidate.id, candidate]),
      );
      foldersById.set(folder.id, folder);
      const notes = await localDb.notes.toArray();
      for (const note of notes) {
        const noteFolder = foldersById.get(note.folderId);
        const needsDefault =
          !note.folderId ||
          !noteFolder ||
          (!note.deletedAt && noteFolder.deletedAt !== null);
        if (!needsDefault) continue;

        const updated = {
          ...note,
          folderId: defaultFolderId,
          updatedAt: new Date().toISOString(),
        };
        await localDb.notes.put(updated);
        const isOwnerNote =
          !note.accessRole || note.accessRole === "owner";
        if (!updated.deletedAt && isOwnerNote) {
          await enqueueNoteUpsert(updated);
        }
      }
    },
  );
  return defaultFolderId;
}

export async function createFolder(name: string) {
  const normalizedName = normalizeFolderName(name);
  if (await findActiveFolderNamed(normalizedName)) {
    throw new Error("已有同名文件夹。");
  }

  const folder: LocalFolder = {
    id: crypto.randomUUID(),
    name: normalizedName,
    isDefault: false,
    version: 0,
    seq: 0,
    deletedAt: null,
    updatedAt: new Date().toISOString(),
  };
  await localDb.transaction("rw", localDb.folders, localDb.outbox, async () => {
    await localDb.folders.add(folder);
    await enqueueFolderUpsert(folder);
  });
  requestSync();
  return folder;
}

export async function renameFolder(id: string, name: string) {
  const normalizedName = normalizeFolderName(name);
  await localDb.transaction("rw", localDb.folders, localDb.outbox, async () => {
    const folder = await localDb.folders.get(id);
    if (!folder || folder.deletedAt) throw new Error("找不到要重命名的文件夹。");
    if (folder.isDefault) throw new Error("默认空间不能重命名。");
    if (await findActiveFolderNamed(normalizedName, id)) {
      throw new Error("已有同名文件夹。");
    }

    const updated = {
      ...folder,
      name: normalizedName,
      updatedAt: new Date().toISOString(),
    };
    await localDb.folders.put(updated);
    await enqueueFolderUpsert(updated);
  });
  requestSync();
}

export async function deleteFolder(id: string) {
  await localDb.transaction(
    "rw",
    localDb.folders,
    localDb.notes,
    localDb.outbox,
    localDb.meta,
    async () => {
      const folder = await localDb.folders.get(id);
      if (!folder || folder.deletedAt) return;
      if (folder.isDefault) throw new Error("默认空间不能删除。");

      const defaultFolderId = (await localDb.meta.get("defaultFolderId"))?.value;
      const defaultFolder = defaultFolderId
        ? await localDb.folders.get(defaultFolderId)
        : undefined;
      if (!defaultFolder || defaultFolder.deletedAt) {
        throw new Error("找不到默认空间，无法移动文件夹中的笔记。");
      }

      const notes = await localDb.notes
        .where("folderId")
        .equals(id)
        .toArray();
      for (const note of notes) {
        if (note.deletedAt) continue;
        const updated = {
          ...note,
          folderId: defaultFolder.id,
          updatedAt: new Date().toISOString(),
        };
        await localDb.notes.put(updated);
        if (!note.accessRole || note.accessRole === "owner") {
          await enqueueNoteUpsert(updated);
        }
      }

      const deleted = {
        ...folder,
        deletedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      await localDb.folders.put(deleted);
      await enqueueFolderDelete(deleted);
    },
  );
  requestSync();
}

export async function moveNoteToFolder(noteId: string, folderId: string) {
  await localDb.transaction(
    "rw",
    localDb.notes,
    localDb.folders,
    localDb.outbox,
    async () => {
      const [note, folder] = await Promise.all([
        localDb.notes.get(noteId),
        localDb.folders.get(folderId),
      ]);
      if (!note || note.deletedAt) {
        throw new Error("只能移动当前文件夹中的活动笔记。");
      }
      if (note.accessRole && note.accessRole !== "owner") {
        throw new Error("只有笔记所有者可以移动这篇共享笔记。");
      }
      if (!folder || folder.deletedAt) {
        throw new Error("目标文件夹不存在，请重新选择文件夹。");
      }
      if (note.folderId === folder.id) return;

      const moved = {
        ...note,
        folderId: folder.id,
        updatedAt: new Date().toISOString(),
      };
      await localDb.notes.put(moved);
      await enqueueNoteUpsert(moved);
    },
  );
  requestSync();
}
