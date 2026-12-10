import { BehaviorSubject, Subject, Subscription, debounceTime, exhaustMap, from } from "rxjs";
import { Awareness } from "y-protocols/awareness";
import * as Y from "yjs";
import { z } from "zod";
import { localDb, type LocalDocument } from "@/lib/local-db";

const TEXT_KEY = "content";
const LOCAL_ORIGIN = Symbol("local-cache");
const REMOTE_ORIGIN = Symbol("remote-snapshot");

const snapshotSchema = z.object({
  noteId: z.string(),
  state: z.string().nullable(),
  version: z.number().int().min(0),
  content: z.string(),
  title: z.string().optional(),
  role: z.enum(["owner", "editor", "viewer"]).optional(),
});

type Snapshot = z.infer<typeof snapshotSchema>;

export type DocumentSyncStatus =
  | "loading"
  | "dirty"
  | "saving"
  | "saved"
  | "offline"
  | "error";

export interface NoteDocumentSession {
  noteId: string;
  doc: Y.Doc;
  text: Y.Text;
  awareness: Awareness;
  undoManager: Y.UndoManager;
  status$: BehaviorSubject<DocumentSyncStatus>;
  text$: BehaviorSubject<string>;
  flush: () => Promise<void>;
  refresh: () => Promise<void>;
  destroy: () => void;
  discard: () => void;
}

export type OpenNoteDocumentResult =
  | { status: "ready"; session: NoteDocumentSession }
  | { status: "needs-network" }
  | { status: "denied"; message: string };

interface SessionEntry {
  session: NoteDocumentSession;
  refs: number;
  disposeTimer?: number;
}

const entries = new Map<string, SessionEntry>();
const opening = new Map<string, Promise<OpenNoteDocumentResult>>();

class NoteNotReadyError extends Error {}

const EMPTY_VECTOR = Y.encodeStateVector(new Y.Doc());

function emptyVector() {
  return EMPTY_VECTOR;
}

function toBase64(bytes: Uint8Array) {
  let binary = "";
  const chunkSize = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(
      ...bytes.subarray(offset, offset + chunkSize),
    );
  }
  return btoa(binary);
}

function fromBase64(value: string) {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

function unauthorized() {
  window.dispatchEvent(new Event("cloud-notes:unauthorized"));
}

async function fetchSnapshot(noteId: string) {
  const response = await fetch(`/api/notes/${noteId}/document`, {
    cache: "no-store",
  });
  if (response.status === 401) {
    unauthorized();
    return {
      status: "denied" as const,
      code: "unauthorized" as const,
      message: "登录状态已失效。",
    };
  }
  if (response.status === 403) {
    return {
      status: "denied" as const,
      code: "forbidden" as const,
      message: "你没有访问这篇笔记的权限。",
    };
  }
  if (response.status === 404) {
    return {
      status: "denied" as const,
      code: "not_found" as const,
      message: "笔记不存在或已被删除。",
    };
  }
  if (!response.ok) {
    throw new Error(`读取笔记文档失败（${response.status}）`);
  }
  return {
    status: "ok" as const,
    snapshot: snapshotSchema.parse(await response.json()),
  };
}

async function pushSnapshot(
  noteId: string,
  update: Uint8Array,
  baseVersion: number,
) {
  const response = await fetch(`/api/notes/${noteId}/document`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      update: toBase64(update),
      baseVersion,
    }),
  });
  if (response.status === 401) {
    unauthorized();
    throw new Error("登录状态已失效。");
  }
  if (response.status === 404) {
    // The metadata row may still be waiting in the outbox. Keep the local
    // document dirty and retry after the next metadata push.
    throw new NoteNotReadyError("笔记尚未同步到服务器。");
  }
  if (response.status === 403) {
    throw new Error("你没有编辑这篇笔记的权限。");
  }
  if (response.status === 409) {
    return {
      conflict: true as const,
      snapshot: snapshotSchema.parse(await response.json()),
    };
  }
  if (!response.ok) {
    throw new Error(`保存笔记失败（${response.status}）`);
  }
  return {
    conflict: false as const,
    snapshot: snapshotSchema.parse(await response.json()),
  };
}

function createSession(
  noteId: string,
  doc: Y.Doc,
  text: Y.Text,
  syncedVector: Uint8Array,
  version: number,
  initialDirty = false,
) {
  const status$ = new BehaviorSubject<DocumentSyncStatus>("loading");
  const text$ = new BehaviorSubject(text.toString());
  const changes$ = new Subject<void>();
  const subscriptions = new Subscription();
  const awareness = new Awareness(doc);
  const undoManager = new Y.UndoManager(text, { captureTimeout: 600 });

  let currentVersion = version;
  let currentSyncedVector = syncedVector;
  let dirty =
    initialDirty || Y.encodeStateAsUpdate(doc, syncedVector).byteLength > 2;
  let saving = false;
  let destroyed = false;

  const persistLocal = async () => {
    if (destroyed) return;
    // Encode before the first await so destroy() cannot tear down the Y.Doc
    // while the last snapshot is still being prepared.
    const record: LocalDocument = {
      noteId,
      state: Y.encodeStateAsUpdate(doc),
      syncedVector: currentSyncedVector,
      version: currentVersion,
      dirty,
      updatedAt: new Date().toISOString(),
    };
    const note = await localDb.notes.get(noteId).catch(() => undefined);
    if (!note) return;
    await localDb.documents.put(record).catch(() => undefined);
  };

  const mirrorToNote = async () => {
    if (destroyed) return;
    const content = text.toString();
    await localDb.notes
      .update(noteId, { content, updatedAt: new Date().toISOString() })
      .catch(() => undefined);
  };

  const applyRemoteSnapshot = (snapshot: Snapshot) => {
    if (snapshot.state) {
      const state = fromBase64(snapshot.state);
      const remote = new Y.Doc();
      Y.applyUpdate(remote, state);
      Y.applyUpdate(doc, state, REMOTE_ORIGIN);
      currentSyncedVector = Y.encodeStateVector(remote);
      remote.destroy();
    }
    currentVersion = snapshot.version;
    text$.next(text.toString());
  };

  const push = async () => {
    if (destroyed || saving || !dirty) return;
    if (!navigator.onLine) {
      status$.next("offline");
      return;
    }

    saving = true;
    status$.next("saving");
    try {
      const update = Y.encodeStateAsUpdate(doc, currentSyncedVector);
      if (update.byteLength <= 2) {
        dirty = false;
        status$.next("saved");
        return;
      }

      const wasBootstrap = currentVersion === 0;
      const result = await pushSnapshot(noteId, update, currentVersion);
      if (destroyed) return;
      applyRemoteSnapshot(result.snapshot);
      if (result.conflict && !result.snapshot.state) {
        throw new Error("文档版本冲突，请刷新后重试。");
      }

      // A 409 bootstrap means another device created the document first. The
      // returned state is authoritative, so do not push a second independent
      // bootstrap history over it.
      if (result.conflict && wasBootstrap) {
        dirty = false;
      } else {
        const pending = Y.encodeStateAsUpdate(doc, currentSyncedVector);
        dirty = pending.byteLength > 2;
      }

      await persistLocal();
      await mirrorToNote();
      status$.next(dirty ? "dirty" : "saved");
    } catch (error) {
      if (error instanceof NoteNotReadyError) {
        status$.next("dirty");
      } else {
        console.error("Failed to save note document", error);
        status$.next(navigator.onLine ? "error" : "offline");
      }
    } finally {
      saving = false;
    }
  };

  const onUpdate = (_update: Uint8Array, origin: unknown) => {
    text$.next(text.toString());
    if (origin === REMOTE_ORIGIN || origin === LOCAL_ORIGIN) return;
    dirty = true;
    if (status$.value !== "saving") status$.next("dirty");
    changes$.next();
  };

  doc.on("update", onUpdate);
  subscriptions.add(
    changes$.pipe(debounceTime(350)).subscribe(() => void persistLocal()),
  );
  subscriptions.add(
    changes$.pipe(debounceTime(500)).subscribe(() => void mirrorToNote()),
  );
  subscriptions.add(
    changes$
      .pipe(debounceTime(1000), exhaustMap(() => from(push())))
      .subscribe(),
  );

  status$.next(dirty ? "dirty" : "saved");
  if (dirty) changes$.next();

  return {
    noteId,
    doc,
    text,
    awareness,
    undoManager,
    status$,
    text$,
    async flush() {
      await persistLocal();
      await mirrorToNote();
      await push();
    },
    async refresh() {
      if (destroyed || !navigator.onLine) return;
      try {
        const result = await fetchSnapshot(noteId);
        if (result.status !== "ok") return;
        applyRemoteSnapshot(result.snapshot);
        const pending = Y.encodeStateAsUpdate(doc, currentSyncedVector);
        dirty = pending.byteLength > 2;
        await persistLocal();
        await mirrorToNote();
        if (dirty) await push();
      } catch (error) {
        console.error("Failed to refresh note document", error);
        status$.next(navigator.onLine ? "error" : "offline");
      }
    },
    destroy() {
      if (destroyed) return;
      // Persist before flipping the flag: persistLocal refuses to run on a
      // destroyed session, and closing a note must not lose the last edits.
      void persistLocal();
      void mirrorToNote();
      destroyed = true;
      changes$.complete();
      subscriptions.unsubscribe();
      doc.off("update", onUpdate);
      undoManager.destroy();
      awareness.destroy();
      doc.destroy();
    },
    discard() {
      if (destroyed) return;
      destroyed = true;
      changes$.complete();
      subscriptions.unsubscribe();
      doc.off("update", onUpdate);
      undoManager.destroy();
      awareness.destroy();
      doc.destroy();
    },
  } satisfies NoteDocumentSession;
}

async function createSessionOnline(
  noteId: string,
  local: LocalDocument | undefined,
  fallbackContent: string,
): Promise<OpenNoteDocumentResult> {
  const hadLocal = Boolean(local);
  let doc = new Y.Doc();
  let text = doc.getText(TEXT_KEY);
  if (local) {
    Y.applyUpdate(doc, local.state, LOCAL_ORIGIN);
  } else if (fallbackContent) {
    text.insert(0, fallbackContent);
  }

  let syncedVector = local?.syncedVector ?? emptyVector();
  let version = local?.version ?? 0;

  let fetched: Awaited<ReturnType<typeof fetchSnapshot>>;
  try {
    fetched = await fetchSnapshot(noteId);
  } catch (error) {
    console.error("Failed to open note document", error);
    if (!hadLocal) return { status: "needs-network" };
    const session = createSession(
      noteId,
      doc,
      text,
      syncedVector,
      version,
      local?.dirty,
    );
    session.status$.next("offline");
    return { status: "ready", session };
  }

  if (fetched.status === "denied") {
    const localNote = await localDb.notes
      .get(noteId)
      .catch(() => undefined);
    if (fetched.code === "not_found" && (hadLocal || localNote)) {
      // A brand-new local note may not have reached the server yet. Let the
      // editor work locally; the next metadata push creates the row.
      const session = createSession(
        noteId,
        doc,
        text,
        syncedVector,
        version,
        local?.dirty,
      );
      return { status: "ready", session };
    }
    doc.destroy();
    return { status: "denied", message: fetched.message };
  }

  const snapshot = fetched.snapshot;
  if (snapshot.state) {
    if (!hadLocal) {
      // Never create a second, independent Yjs history for an existing
      // document: start from the server snapshot instead of the text mirror.
      doc.destroy();
      doc = new Y.Doc();
      text = doc.getText(TEXT_KEY);
      Y.applyUpdate(doc, fromBase64(snapshot.state), LOCAL_ORIGIN);
      syncedVector = Y.encodeStateVector(doc);
      version = snapshot.version;
    } else {
      const remote = new Y.Doc();
      Y.applyUpdate(remote, fromBase64(snapshot.state));
      Y.applyUpdate(doc, fromBase64(snapshot.state), REMOTE_ORIGIN);
      syncedVector = Y.encodeStateVector(remote);
      version = snapshot.version;
      remote.destroy();
    }
  } else {
    // The server has no Yjs document yet. This client becomes the source of
    // truth, so send the complete document rather than an empty diff.
    syncedVector = emptyVector();
    version = 0;
    const update = Y.encodeStateAsUpdate(doc);
    let response: Awaited<ReturnType<typeof pushSnapshot>>;
    try {
      response = await pushSnapshot(noteId, update, 0);
    } catch (error) {
      console.error("Failed to initialize note document", error);
      if (!hadLocal) {
        doc.destroy();
        return { status: "needs-network" };
      }
      const session = createSession(
        noteId,
        doc,
        text,
        syncedVector,
        version,
        local?.dirty,
      );
      session.status$.next("offline");
      return { status: "ready", session };
    }
    if (response.conflict && response.snapshot.state) {
      // Another device won the bootstrap race.
      if (!hadLocal) {
        doc.destroy();
        doc = new Y.Doc();
        text = doc.getText(TEXT_KEY);
        Y.applyUpdate(doc, fromBase64(response.snapshot.state), LOCAL_ORIGIN);
      } else {
        Y.applyUpdate(doc, fromBase64(response.snapshot.state), REMOTE_ORIGIN);
      }
      const remote = new Y.Doc();
      Y.applyUpdate(remote, fromBase64(response.snapshot.state));
      syncedVector = Y.encodeStateVector(remote);
      version = response.snapshot.version;
      remote.destroy();
    } else {
      version = response.snapshot.version;
      const remote = new Y.Doc();
      if (response.snapshot.state) {
        Y.applyUpdate(remote, fromBase64(response.snapshot.state));
        syncedVector = Y.encodeStateVector(remote);
      }
      remote.destroy();
    }
  }

  const session = createSession(
    noteId,
    doc,
    text,
    syncedVector,
    version,
    local?.dirty,
  );
  return { status: "ready", session };
}

async function createSessionResult(
  noteId: string,
  fallbackContent: string,
): Promise<OpenNoteDocumentResult> {
  const local = await localDb.documents.get(noteId);
  if (!local && !navigator.onLine) return { status: "needs-network" };
  if (!navigator.onLine) {
    const doc = new Y.Doc();
    Y.applyUpdate(doc, local!.state, LOCAL_ORIGIN);
    const session = createSession(
      noteId,
      doc,
      doc.getText(TEXT_KEY),
      local!.syncedVector,
      local!.version,
      local!.dirty,
    );
    session.status$.next("offline");
    return { status: "ready", session };
  }
  return createSessionOnline(noteId, local, fallbackContent);
}

export async function openNoteDocument(
  noteId: string,
  fallbackContent: string,
): Promise<OpenNoteDocumentResult> {
  const existing = entries.get(noteId);
  if (existing) {
    if (existing.disposeTimer) {
      window.clearTimeout(existing.disposeTimer);
      existing.disposeTimer = undefined;
    }
    existing.refs += 1;
    return { status: "ready", session: existing.session };
  }

  const pending = opening.get(noteId);
  if (pending) {
    const result = await pending;
    const entry = entries.get(noteId);
    if (entry) {
      if (entry.disposeTimer) {
        window.clearTimeout(entry.disposeTimer);
        entry.disposeTimer = undefined;
      }
      entry.refs += 1;
    }
    return result;
  }

  const promise = createSessionResult(noteId, fallbackContent);
  opening.set(noteId, promise);
  try {
    const result = await promise;
    if (result.status === "ready") {
      entries.set(noteId, { session: result.session, refs: 1 });
    }
    return result;
  } finally {
    opening.delete(noteId);
  }
}

export function forgetNoteDocument(session: NoteDocumentSession) {
  const entry = entries.get(session.noteId);
  if (entry?.session === session) {
    if (entry.disposeTimer) window.clearTimeout(entry.disposeTimer);
    entries.delete(session.noteId);
  }
  session.discard();
}

export function releaseNoteDocument(session: NoteDocumentSession) {
  const entry = entries.get(session.noteId);
  if (!entry) {
    session.destroy();
    return;
  }
  entry.refs -= 1;
  if (entry.refs > 0) return;
  entry.disposeTimer = window.setTimeout(() => {
    entries.delete(session.noteId);
    session.destroy();
  }, 1000);
}

export async function flushOpenDocuments() {
  await Promise.allSettled(
    Array.from(entries.values(), (entry) => entry.session.flush()),
  );
}

/**
 * Flushes open editors and documents whose tab was already closed. Without
 * the second pass, typing in a note and immediately navigating away could
 * leave a dirty snapshot that no open session owns.
 */
export async function flushAllDocuments() {
  await flushOpenDocuments();

  const dirtyDocuments = await localDb.documents
    .filter((document) => Boolean(document.dirty))
    .toArray();

  for (const record of dirtyDocuments) {
    const note = await localDb.notes.get(record.noteId);
    if (!note || note.deletedAt || note.accessRole === "viewer") continue;

    const doc = new Y.Doc();
    const remote = new Y.Doc();
    try {
      Y.applyUpdate(doc, record.state, LOCAL_ORIGIN);
      const update = Y.encodeStateAsUpdate(doc, record.syncedVector);
      if (update.byteLength <= 2) {
        await localDb.documents.update(record.noteId, { dirty: false });
        continue;
      }

      const result = await pushSnapshot(
        record.noteId,
        update,
        record.version,
      );
      if (result.conflict && !result.snapshot.state) continue;

      if (result.snapshot.state) {
        const state = fromBase64(result.snapshot.state);
        Y.applyUpdate(remote, state);
        Y.applyUpdate(doc, state);
      }

      const pending = Y.encodeStateAsUpdate(
        doc,
        Y.encodeStateVector(remote),
      );
      const isBootstrapConflict =
        result.conflict && record.version === 0;
      await localDb.documents.put({
        noteId: record.noteId,
        state: Y.encodeStateAsUpdate(doc),
        syncedVector: Y.encodeStateVector(remote),
        version: result.snapshot.version,
        dirty: pending.byteLength > 2 && !isBootstrapConflict,
        updatedAt: new Date().toISOString(),
      });
      await localDb.notes.update(record.noteId, {
        content: doc.getText(TEXT_KEY).toString(),
        updatedAt: new Date().toISOString(),
      });
    } catch (error) {
      if (!(error instanceof NoteNotReadyError)) {
        console.error("Failed to flush closed note document", error);
      }
    } finally {
      doc.destroy();
      remote.destroy();
    }
  }
}

export async function refreshOpenDocuments() {
  await Promise.allSettled(
    Array.from(entries.values(), (entry) => entry.session.refresh()),
  );
}

export async function hasPendingDocumentChanges() {
  const inMemory = Array.from(entries.values()).some((entry) => {
    const status = entry.session.status$.value;
    return status === "dirty" || status === "saving" || status === "error";
  });
  if (inMemory) return true;
  const count = await localDb.documents
    .filter((document) => Boolean(document.dirty))
    .count();
  return count > 0;
}
