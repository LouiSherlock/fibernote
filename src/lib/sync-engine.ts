import { localDb, type LocalNote, type OutboxOp } from "@/lib/local-db";
import { getDeviceId, registerDevice } from "@/lib/device";
import { enqueueNoteUpsert } from "@/lib/note-store";
import { useSyncStatus, useUi } from "@/lib/ui-store";
import {
  pullResponseSchema,
  pushResponseSchema,
  type OpResult,
  type PullResponse,
  type ServerFolder,
  type ServerNote,
  type ServerTag,
} from "@/lib/sync-schema";

const BATCH_SIZE = 50;
let timer: ReturnType<typeof setTimeout> | undefined;

function requestLogin() {
  window.dispatchEvent(new Event("cloud-notes:unauthorized"));
}

export function requestSync(delay = 1500) {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => void syncNow(), delay);
}

export function cancelScheduledSync() {
  if (timer) clearTimeout(timer);
  timer = undefined;
}

export async function syncNow() {
  const status = useSyncStatus.getState();
  if (!navigator.onLine) {
    status.set("offline");
    return "offline" as const;
  }

  const runSync = async () => {
    status.set("syncing");
    try {
      await registerDevice();
      await push();
      await pull();
      useSyncStatus.getState().markSynced();
      return "idle" as const;
    } catch (error) {
      console.error("Sync failed", error);
      useSyncStatus.getState().set("error");
      return "error" as const;
    }
  };

  // Web Locks keeps multiple tabs from syncing the same IndexedDB at once.
  // Older or non-secure contexts do not expose it; a single tab still syncs.
  if (!navigator.locks) return runSync();

  return navigator.locks.request(
    "cloud-notes-sync",
    { ifAvailable: true },
    async (lock) => {
      if (!lock) return useSyncStatus.getState().status;
      return runSync();
    },
  );
}

function operationKey(operation: OutboxOp) {
  if (operation.entity === "tag") return `tag:${operation.tagId}`;
  if (operation.entity === "note") return `note:${operation.noteId}`;
  return `folder:${operation.folderId}`;
}

async function push() {
  for (;;) {
    const queued = await localDb.outbox.orderBy("createdAt").toArray();
    const folderUpserts = queued.filter(
      (operation) =>
        operation.entity === "folder" && operation.action === "upsert",
    );
    const tagUpserts = queued.filter(
      (operation) =>
        operation.entity === "tag" && operation.action === "upsert",
    );
    const noteOperations = queued.filter(
      (operation) => operation.entity === "note",
    );
    const candidates =
      folderUpserts.length > 0
        ? folderUpserts
        : tagUpserts.length > 0
          ? tagUpserts
          : noteOperations.length > 0
            ? noteOperations
            : queued.filter(
                (operation) =>
                  operation.entity === "folder" ||
                  (operation.entity === "tag" &&
                    operation.action === "delete"),
              );
    const seen = new Set<string>();
    const batch = candidates
      .filter((operation) => {
        const key = operationKey(operation);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .slice(0, BATCH_SIZE);
    if (batch.length === 0) return;

    await localDb.outbox.bulkUpdate(
      batch.map((operation) => ({
        key: operation.operationId,
        changes: { inFlight: 1 as const },
      })),
    );

    const response = await fetch("/api/sync/push", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        deviceId: getDeviceId(),
        operations: batch.map(toWire),
      }),
    });
    if (response.status === 401) {
      requestLogin();
      return;
    }
    if (!response.ok) {
      throw new Error(`Push failed: ${response.status}`);
    }

    const body: unknown = await response.json();
    const parsed = pushResponseSchema.safeParse(body);
    if (!parsed.success) {
      throw new Error("The sync server returned an invalid push response.");
    }
    if (
      parsed.data.results.length !== batch.length ||
      parsed.data.results.some(
        (result, index) => result.operationId !== batch[index].operationId,
      )
    ) {
      throw new Error("The sync server returned an incomplete push response.");
    }
    for (const result of parsed.data.results) {
      await applyResult(result);
    }
  }
}

function toWire(operation: OutboxOp) {
  if (operation.entity === "note") {
    return {
      operationId: operation.operationId,
      entity: operation.entity,
      noteId: operation.noteId,
      action: operation.action,
      baseVersion: operation.baseVersion,
      ...(operation.payload ? { payload: operation.payload } : {}),
    };
  }
  if (operation.entity === "folder") {
    return {
      operationId: operation.operationId,
      entity: operation.entity,
      folderId: operation.folderId,
      action: operation.action,
      baseVersion: operation.baseVersion,
      ...(operation.payload ? { payload: operation.payload } : {}),
    };
  }
  return {
    operationId: operation.operationId,
    entity: operation.entity,
    tagId: operation.tagId,
    action: operation.action,
    baseVersion: operation.baseVersion,
    ...(operation.payload ? { payload: operation.payload } : {}),
  };
}

async function applyResult(result: OpResult) {
  const currentOperation = await localDb.outbox.get(result.operationId);
  if (!currentOperation) return;
  if (currentOperation.entity === "tag") {
    await applyTagResult(currentOperation.tagId, result);
  } else if (currentOperation.entity === "folder") {
    await applyFolderResult(currentOperation.folderId, result);
  } else {
    await applyNoteResult(currentOperation.noteId, result);
  }
}

async function applyNoteResult(noteId: string, result: OpResult) {
  await localDb.transaction("rw", localDb.notes, localDb.outbox, async () => {
    const operation = await localDb.outbox.get(result.operationId);
    if (!operation || operation.entity !== "note") return;
    await localDb.outbox.delete(operation.operationId);

    const remaining = await localDb.outbox
      .where("noteId")
      .equals(noteId)
      .toArray();
    const remainingIds = remaining.map((item) => item.operationId);

    if (result.status === "applied" && result.note) {
      if (remaining.length === 0) {
        await putServerNote(result.note);
      } else {
        await localDb.outbox.bulkUpdate(
          remainingIds.map((key) => ({
            key,
            changes: { baseVersion: result.note!.version },
          })),
        );
        await localDb.notes.update(noteId, { version: result.note.version });
      }
      return;
    }

    if (result.status === "conflict" && result.note) {
      if (remainingIds.length > 0) {
        await localDb.outbox.bulkDelete(remainingIds);
      }
      const local = await localDb.notes.get(noteId);
      if (local && !local.deletedAt && operation.action === "upsert") {
        const now = new Date().toISOString();
        const title = `${local.title || "无标题"}（冲突副本）`;
        const copy: LocalNote = {
          ...local,
          id: crypto.randomUUID(),
          title,
          version: 0,
          updatedAt: now,
        };
        await localDb.notes.put(copy);
        await enqueueNoteUpsert(copy);
      }
      await putServerNote(result.note);
      return;
    }

    if (remainingIds.length > 0) {
      await localDb.outbox.bulkDelete(remainingIds);
    }
    if (result.note) {
      await putServerNote(result.note);
      return;
    }
    await localDb.notes.delete(noteId);
  });
}

async function applyFolderResult(folderId: string, result: OpResult) {
  await localDb.transaction(
    "rw",
    localDb.folders,
    localDb.notes,
    localDb.outbox,
    localDb.meta,
    async () => {
      const operation = await localDb.outbox.get(result.operationId);
      if (!operation || operation.entity !== "folder") return;
      await localDb.outbox.delete(operation.operationId);

      const remaining = await localDb.outbox
        .where("folderId")
        .equals(folderId)
        .toArray();
      const remainingIds = remaining.map((item) => item.operationId);

      if (result.status === "applied" && result.folder) {
        if (remaining.length === 0) {
          await putServerFolder(result.folder);
        } else {
          await localDb.outbox.bulkUpdate(
            remainingIds.map((key) => ({
              key,
              changes: { baseVersion: result.folder!.version },
            })),
          );
          await localDb.folders.update(folderId, {
            version: result.folder.version,
            seq: result.folder.seq,
          });
        }
        return;
      }

      if (
        result.status === "conflict" &&
        result.folder &&
        (result.reason === "duplicate_name" ||
          result.reason === "duplicate_default")
      ) {
        await mergeDuplicateFolder(folderId, result.folder, remainingIds);
        return;
      }

      if (remainingIds.length > 0) {
        await localDb.outbox.bulkDelete(remainingIds);
      }
      if (result.folder) {
        await putServerFolder(result.folder);
        return;
      }
      await localDb.folders.delete(folderId);
    },
  );
}

async function mergeDuplicateFolder(
  localFolderId: string,
  serverFolder: ServerFolder,
  pendingOperationIds: string[],
) {
  if (pendingOperationIds.length > 0) {
    await localDb.outbox.bulkDelete(pendingOperationIds);
  }
  const localFolder = await localDb.folders.get(localFolderId);
  const linkedNotes = await localDb.notes
    .where("folderId")
    .equals(localFolderId)
    .toArray();
  for (const note of linkedNotes) {
    const updated = {
      ...note,
      folderId: serverFolder.id,
      updatedAt: new Date().toISOString(),
    };
    await localDb.notes.put(updated);
    if (!note.deletedAt) await enqueueNoteUpsert(updated);
  }
  if (localFolder?.isDefault || serverFolder.isDefault) {
    await localDb.meta.put({
      key: "defaultFolderId",
      value: serverFolder.id,
    });
  }
  await localDb.folders.delete(localFolderId);
  await putServerFolder(serverFolder);
  const uiState = useUi.getState();
  if (!uiState.isTrashView && uiState.selectedFolderId === localFolderId) {
    uiState.selectFolder(serverFolder.id);
  }
}

async function applyTagResult(tagId: string, result: OpResult) {
  await localDb.transaction(
    "rw",
    localDb.tags,
    localDb.notes,
    localDb.outbox,
    async () => {
      const operation = await localDb.outbox.get(result.operationId);
      if (!operation || operation.entity !== "tag") return;
      await localDb.outbox.delete(operation.operationId);

      const remaining = await localDb.outbox
        .where("tagId")
        .equals(tagId)
        .toArray();
      const remainingIds = remaining.map((item) => item.operationId);

      if (result.status === "applied" && result.tag) {
        if (remaining.length === 0) {
          await putServerTag(result.tag);
        } else {
          await localDb.outbox.bulkUpdate(
            remainingIds.map((key) => ({
              key,
              changes: { baseVersion: result.tag!.version },
            })),
          );
          await localDb.tags.update(tagId, { version: result.tag.version });
        }
        return;
      }

      if (
        result.status === "conflict" &&
        result.reason === "duplicate_name" &&
        result.tag
      ) {
        await mergeDuplicateTag(tagId, result.tag, remainingIds);
        return;
      }

      if (remainingIds.length > 0) {
        await localDb.outbox.bulkDelete(remainingIds);
      }
      if (result.status === "conflict" && result.tag) {
        await putServerTag(result.tag);
        return;
      }
      await removeTagReferences(tagId, null);
      await localDb.tags.delete(tagId);
    },
  );
}

async function mergeDuplicateTag(
  localTagId: string,
  serverTag: ServerTag,
  pendingOperationIds: string[],
) {
  if (pendingOperationIds.length > 0) {
    await localDb.outbox.bulkDelete(pendingOperationIds);
  }
  await removeTagReferences(localTagId, serverTag.id);
  await localDb.tags.delete(localTagId);
  await putServerTag(serverTag);
}

async function removeTagReferences(
  tagId: string,
  replacementId: string | null,
) {
  const linkedNotes = (await localDb.notes.toArray()).filter((note) =>
    note.tagIds.includes(tagId),
  );
  for (const note of linkedNotes) {
    const tagIds = note.tagIds
      .filter((id) => id !== tagId)
      .concat(replacementId ? [replacementId] : []);
    const updated = {
      ...note,
      tagIds: [...new Set(tagIds)],
      updatedAt: new Date().toISOString(),
    };
    await localDb.notes.put(updated);
    if (!note.deletedAt) await enqueueNoteUpsert(updated);
  }
}

async function putServerNote(note: ServerNote) {
  if (note.purgedAt) {
    await localDb.notes.delete(note.id);
    return;
  }
  await localDb.notes.put({
    id: note.id,
    folderId: note.folderId,
    title: note.title,
    content: note.content,
    contentType: "markdown",
    tagIds: note.tagIds,
    version: note.version,
    deletedAt: note.deletedAt,
    updatedAt: note.updatedAt,
  });
}

async function putServerFolder(folder: ServerFolder) {
  await localDb.folders.put({
    id: folder.id,
    name: folder.name,
    isDefault: folder.isDefault,
    version: folder.version,
    seq: folder.seq,
    deletedAt: folder.deletedAt,
    updatedAt: folder.updatedAt,
  });
}

async function putServerTag(tag: ServerTag) {
  if (tag.deletedAt) {
    await localDb.tags.delete(tag.id);
    return;
  }
  await localDb.tags.put({
    id: tag.id,
    name: tag.name,
    color: tag.color,
    version: tag.version,
    seq: tag.seq,
    deletedAt: null,
    updatedAt: tag.updatedAt,
  });
}

async function pull() {
  for (;;) {
    const cursor = Number((await localDb.meta.get("cursor"))?.value ?? 0);
    const response = await fetch(`/api/sync/pull?cursor=${cursor}&limit=200`);
    if (response.status === 401) {
      requestLogin();
      return;
    }
    if (!response.ok) {
      throw new Error(`Pull failed: ${response.status}`);
    }

    const body: unknown = await response.json();
    const parsed = pullResponseSchema.safeParse(body);
    if (!parsed.success) {
      throw new Error("The sync server returned an invalid pull response.");
    }
    const data: PullResponse = parsed.data;
    await localDb.transaction(
      "rw",
      localDb.folders,
      localDb.notes,
      localDb.tags,
      localDb.outbox,
      localDb.meta,
      async () => {
        for (const folder of data.folders) {
          const pending = await localDb.outbox
            .where("folderId")
            .equals(folder.id)
            .count();
          if (pending === 0) await putServerFolder(folder);
        }
        for (const note of data.notes) {
          const pending = await localDb.outbox
            .where("noteId")
            .equals(note.id)
            .count();
          if (pending === 0) await putServerNote(note);
        }
        for (const tag of data.tags) {
          const pending = await localDb.outbox
            .where("tagId")
            .equals(tag.id)
            .count();
          if (pending === 0) await putServerTag(tag);
        }
        await localDb.meta.put({
          key: "cursor",
          value: String(data.nextCursor),
        });
      },
    );

    if (!data.hasMore) return;
  }
}
