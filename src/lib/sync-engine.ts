import { Subject, Subscription, catchError, concatMap, from, map, merge, of, switchMap, takeUntil, timer } from "rxjs";
import { localDb, type LocalNote, type OutboxOp } from "@/lib/local-db";
import { getDeviceId, registerDevice } from "@/lib/device";
import {
  flushAllDocuments,
  refreshOpenDocuments,
} from "@/lib/note-document";
import { enqueueNoteUpsert } from "@/lib/note-store";
import { useSyncStatus, useUi } from "@/lib/ui-store";
import { syncEvents$ } from "@/lib/sync-events";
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

export type SyncResult = "idle" | "error" | "offline" | "syncing";

interface SyncRequest {
  resolve?: (result: SyncResult) => void;
}

const manualRequests$ = new Subject<SyncRequest>();
const autoTrigger$ = new Subject<void>();
const cancelAuto$ = new Subject<void>();

let autoDelay = 1500;
let retryAttempt = 0;
let retrySubscription: Subscription | undefined;

function requestLogin() {
  window.dispatchEvent(new Event("cloud-notes:unauthorized"));
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "同步失败，请稍后重试。";
}

function scheduleRetry() {
  retrySubscription?.unsubscribe();
  retryAttempt = Math.min(retryAttempt + 1, 5);
  const delay = Math.min(30_000, 1000 * 2 ** retryAttempt);
  retrySubscription = timer(delay).subscribe(() => autoTrigger$.next());
}

export function requestSync(delay = 1500) {
  autoDelay = delay;
  autoTrigger$.next();
}

export function cancelScheduledSync() {
  cancelAuto$.next();
  retrySubscription?.unsubscribe();
  retrySubscription = undefined;
  retryAttempt = 0;
}

async function runSyncOnce(): Promise<SyncResult> {
  const status = useSyncStatus.getState();
  if (!navigator.onLine) {
    status.set("offline");
    return "offline";
  }

  const run = async (): Promise<SyncResult> => {
    status.set("syncing");
    try {
      await registerDevice();
      // Metadata first: a newly created note must exist on the server before
      // its Yjs document can be bootstrapped.
      await push();
      await flushAllDocuments();
      await pull();
      await refreshOpenDocuments();
      useSyncStatus.getState().markSynced();
      return "idle";
    } catch (error) {
      console.error("Sync failed", error);
      useSyncStatus.getState().set("error", errorMessage(error));
      return "error";
    }
  };

  if (!navigator.locks) return run();

  return navigator.locks.request(
    "cloud-notes-sync",
    { ifAvailable: true },
    async (lock) => {
      if (!lock) return useSyncStatus.getState().status;
      return run();
    },
  );
}

// RxJS serializes all triggers in this tab: edits debounce, background/manual
// requests queue behind an in-flight sync, and failures retry with backoff.
const syncSubscription = merge(
  manualRequests$,
  autoTrigger$.pipe(
    switchMap(() =>
      timer(autoDelay).pipe(
        takeUntil(cancelAuto$),
        map(() => ({}) as SyncRequest),
      ),
    ),
  ),
)
  .pipe(
    concatMap((request) =>
      from(runSyncOnce()).pipe(
        map((result) => ({ request, result })),
        catchError((error: unknown) => {
          const message = errorMessage(error);
          console.error("Sync scheduler failed", error);
          useSyncStatus.getState().set("error", message);
          return of({ request, result: "error" as const });
        }),
      ),
    ),
  )
  .subscribe(({ request, result }) => {
    if (result === "error") {
      scheduleRetry();
    } else {
      retryAttempt = 0;
      retrySubscription?.unsubscribe();
      retrySubscription = undefined;
    }
    request.resolve?.(result);
  });

export function syncNow(): Promise<SyncResult> {
  return new Promise((resolve) => {
    manualRequests$.next({ resolve });
  });
}

// Keep the subscription reachable for HMR cleanup in development.
if (typeof window !== "undefined") {
  window.addEventListener("beforeunload", () => {
    syncSubscription.unsubscribe();
  });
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

async function makeRecoveryCopy(
  local: LocalNote,
  suffix: string,
  eventType: "conflict-copy" | "recovered",
) {
  const defaultFolderId = (await localDb.meta.get("defaultFolderId"))?.value;
  const folder = await localDb.folders.get(local.folderId);
  const folderId =
    folder && !folder.deletedAt
      ? folder.id
      : (defaultFolderId ?? local.folderId);
  const tagRows = await localDb.tags.bulkGet(local.tagIds);
  const tagIds = local.tagIds.filter((_, index) => {
    const tag = tagRows[index];
    return Boolean(tag && !tag.deletedAt);
  });
  const title = `${local.title.trim() || "无标题"}${suffix}`.slice(0, 500);

  const ownerId = (await localDb.meta.get("ownerId"))?.value;
  const copy: LocalNote = {
    ...local,
    id: crypto.randomUUID(),
    ownerId,
    accessRole: "owner",
    folderId,
    title,
    tagIds,
    version: 0,
    deletedAt: null,
    purgePending: false,
    updatedAt: new Date().toISOString(),
  };
  await localDb.notes.put(copy);
  await enqueueNoteUpsert(copy);
  syncEvents$.next({ type: eventType, title });
  return copy;
}

async function applyNoteResult(noteId: string, result: OpResult) {
  await localDb.transaction(
    "rw",
    localDb.notes,
    localDb.folders,
    localDb.tags,
    localDb.outbox,
    localDb.meta,
    async () => {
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
          await makeRecoveryCopy(local, "（冲突副本）", "conflict-copy");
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

      const local = await localDb.notes.get(noteId);
      if (
        operation.action === "upsert" &&
        local &&
        !local.deletedAt
      ) {
        // A rejected upsert must never silently destroy unsynced content.
        // Keep it as a new recovery note; the server will sanitize any stale
        // tag/folder ids on the next push.
        await makeRecoveryCopy(local, "（恢复副本）", "recovered");
      }
      await localDb.notes.delete(noteId);
    },
  );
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
      if (result.status === "rejected") {
        syncEvents$.next({
          type: "operation-rejected",
          entity: "folder",
          reason: result.reason,
        });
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
    if (
      !note.deletedAt &&
      (!note.accessRole || note.accessRole === "owner")
    ) {
      await enqueueNoteUpsert(updated);
    }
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
      if (result.status === "rejected") {
        syncEvents$.next({
          type: "operation-rejected",
          entity: "tag",
          reason: result.reason,
        });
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
    if (
      !note.deletedAt &&
      (!note.accessRole || note.accessRole === "owner")
    ) {
      await enqueueNoteUpsert(updated);
    }
  }
}

async function putServerNote(note: ServerNote) {
  if (note.purgedAt || note.accessRole === "revoked") {
    await localDb.notes.delete(note.id);
    await localDb.documents.delete(note.id);
    return;
  }

  const folder = await localDb.folders.get(note.folderId);
  const defaultFolderId = (await localDb.meta.get("defaultFolderId"))?.value;
  const folderId =
    folder && !folder.deletedAt
      ? note.folderId
      : (defaultFolderId ?? note.folderId);
  const accessRole =
    note.accessRole === "editor" || note.accessRole === "viewer"
      ? note.accessRole
      : "owner";

  await localDb.notes.put({
    id: note.id,
    ownerId: note.ownerId,
    accessRole,
    folderId,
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
      [
        localDb.folders,
        localDb.notes,
        localDb.tags,
        localDb.documents,
        localDb.outbox,
        localDb.meta,
      ],
      async () => {
        for (const folder of data.folders) {
          const pending = await localDb.outbox
            .where("folderId")
            .equals(folder.id)
            .count();
          if (pending === 0) await putServerFolder(folder);
        }
        for (const note of data.notes) {
          if (note.accessRole === "revoked") {
            await putServerNote(note);
            continue;
          }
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
