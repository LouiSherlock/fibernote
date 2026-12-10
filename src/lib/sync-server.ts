import { and, asc, eq, gt, inArray, isNull, ne, sql } from "drizzle-orm";
import type {
  OpResult,
  OpStatus,
  PullResponse,
  ServerFolder,
  ServerNote,
  ServerTag,
  SyncOperation,
} from "@/lib/sync-schema";
import { devices, folders, notes, syncOperations, tags } from "@/db/schema";
import { db } from "@/lib/db";

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
type FolderRow = typeof folders.$inferSelect;
type NoteRow = typeof notes.$inferSelect;
type TagRow = typeof tags.$inferSelect;

async function nextSyncSeq(tx: Transaction) {
  await tx.execute(sql`select pg_advisory_xact_lock(137462, 982341)`);
  const [row] = await tx.select({
    value: sql<number>`nextval('sync_seq')`.mapWith(Number),
  }).from(syncOperations).limit(1);
  if (!row) throw new Error("Could not allocate a sync cursor.");
  return row.value;
}

function toServerNote(row: NoteRow): ServerNote {
  return {
    id: row.id,
    folderId: row.folderId,
    title: row.title,
    content: row.content,
    contentType: "markdown",
    tagIds: row.tagIds,
    version: row.version,
    seq: row.seq,
    deletedAt: row.deletedAt?.toISOString() ?? null,
    purgedAt: row.purgedAt?.toISOString() ?? null,
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toServerFolder(row: FolderRow): ServerFolder {
  return {
    id: row.id,
    name: row.name,
    isDefault: row.isDefault,
    version: row.version,
    seq: row.seq,
    deletedAt: row.deletedAt?.toISOString() ?? null,
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toServerTag(row: TagRow): ServerTag {
  return {
    id: row.id,
    name: row.name,
    color: row.color,
    version: row.version,
    seq: row.seq,
    deletedAt: row.deletedAt?.toISOString() ?? null,
    updatedAt: row.updatedAt.toISOString(),
  };
}

async function findNote(tx: Transaction, userId: string, noteId: string) {
  const [row] = await tx
    .select()
    .from(notes)
    .where(and(eq(notes.id, noteId), eq(notes.userId, userId)))
    .limit(1);
  return row ?? null;
}

async function findTag(tx: Transaction, userId: string, tagId: string) {
  const [row] = await tx
    .select()
    .from(tags)
    .where(and(eq(tags.id, tagId), eq(tags.userId, userId)))
    .limit(1);
  return row ?? null;
}

async function findFolder(tx: Transaction, userId: string, folderId: string) {
  const [row] = await tx
    .select()
    .from(folders)
    .where(and(eq(folders.id, folderId), eq(folders.userId, userId)))
    .limit(1);
  return row ?? null;
}

async function findDefaultFolder(tx: Transaction, userId: string) {
  const [row] = await tx
    .select()
    .from(folders)
    .where(
      and(
        eq(folders.userId, userId),
        eq(folders.isDefault, true),
        isNull(folders.deletedAt),
      ),
    )
    .limit(1);
  return row ?? null;
}

async function ensureDefaultFolder(tx: Transaction, userId: string) {
  const existing = await findDefaultFolder(tx, userId);
  if (existing) return existing;

  const seq = await nextSyncSeq(tx);
  const [created] = await tx
    .insert(folders)
    .values({
      id: crypto.randomUUID(),
      userId,
      name: "默认空间",
      isDefault: true,
      version: 1,
      seq,
    })
    .onConflictDoNothing()
    .returning();
  return created ?? (await findDefaultFolder(tx, userId));
}

async function findDuplicateFolder(
  tx: Transaction,
  userId: string,
  name: string,
  isDefault: boolean,
  exceptId?: string,
) {
  const conditions = [
    eq(folders.userId, userId),
    isNull(folders.deletedAt),
    isDefault
      ? eq(folders.isDefault, true)
      : sql`lower(${folders.name}) = lower(${name})`,
  ];
  if (exceptId) conditions.push(ne(folders.id, exceptId));

  const [row] = await tx
    .select()
    .from(folders)
    .where(and(...conditions))
    .limit(1);
  return row ?? null;
}

async function findDuplicateTag(
  tx: Transaction,
  userId: string,
  name: string,
  exceptId?: string,
) {
  const conditions = [
    eq(tags.userId, userId),
    sql`lower(${tags.name}) = lower(${name})`,
    isNull(tags.deletedAt),
  ];
  if (exceptId) conditions.push(ne(tags.id, exceptId));

  const [row] = await tx
    .select()
    .from(tags)
    .where(and(...conditions))
    .limit(1);
  return row ?? null;
}

async function validateTagIds(
  tx: Transaction,
  userId: string,
  tagIds: string[],
) {
  if (tagIds.length === 0) return true;
  const rows = await tx
    .select({ id: tags.id })
    .from(tags)
    .where(
      and(
        eq(tags.userId, userId),
        inArray(tags.id, tagIds),
        isNull(tags.deletedAt),
      ),
    );
  return rows.length === new Set(tagIds).size;
}

async function applyNote(
  tx: Transaction,
  userId: string,
  operation: Extract<SyncOperation, { entity: "note" }>,
): Promise<OpResult> {
  const result = { operationId: operation.operationId };
  const current = await findNote(tx, userId, operation.noteId);

  if (operation.action === "upsert") {
    if (current?.purgedAt) {
      return { ...result, status: "rejected", reason: "purged" };
    }

    const defaultFolder = current
      ? null
      : await ensureDefaultFolder(tx, userId);
    let folderId =
      operation.payload.folderId ?? current?.folderId ?? defaultFolder?.id;
    if (!folderId) throw new Error("Could not initialize the user's default folder.");
    let folder = await findFolder(tx, userId, folderId);
    if (!folder) {
      return { ...result, status: "rejected", reason: "not_found" };
    }
    if (folder.deletedAt) {
      const activeDefault = await ensureDefaultFolder(tx, userId);
      if (!activeDefault) {
        throw new Error("Could not initialize the user's default folder.");
      }
      folderId = activeDefault.id;
      folder = activeDefault;
    }

    const tagIds = operation.payload.tagIds ?? current?.tagIds ?? [];
    if (!(await validateTagIds(tx, userId, tagIds))) {
      return { ...result, status: "rejected", reason: "not_found" };
    }

    if (operation.baseVersion === 0) {
      const seq = await nextSyncSeq(tx);
      const [created] = await tx
        .insert(notes)
        .values({
          id: operation.noteId,
          userId,
          folderId,
          title: operation.payload.title,
          content: operation.payload.content,
          contentType: operation.payload.contentType,
          tagIds,
          version: 1,
          seq,
        })
        .onConflictDoNothing()
        .returning();
      if (created) return { ...result, status: "applied", note: toServerNote(created) };
    }

    const now = new Date();
    const seq = await nextSyncSeq(tx);
    const [updated] = await tx
      .update(notes)
      .set({
        folderId,
        title: operation.payload.title,
        content: operation.payload.content,
        contentType: operation.payload.contentType,
        tagIds,
        deletedAt: null,
        version: sql`${notes.version} + 1`,
        seq,
        updatedAt: now,
      })
      .where(
        and(
          eq(notes.id, operation.noteId),
          eq(notes.userId, userId),
          eq(notes.version, operation.baseVersion),
        ),
      )
      .returning();
    if (updated) return { ...result, status: "applied", note: toServerNote(updated) };
  } else if (operation.action === "delete") {
    if (current?.purgedAt) {
      return {
        ...result,
        status: "rejected",
        reason: "purged",
        note: toServerNote(current),
      };
    }
    const now = new Date();
    const seq = await nextSyncSeq(tx);
    const [updated] = await tx
      .update(notes)
      .set({
        deletedAt: now,
        version: sql`${notes.version} + 1`,
        seq,
        updatedAt: now,
      })
      .where(
        and(
          eq(notes.id, operation.noteId),
          eq(notes.userId, userId),
          eq(notes.version, operation.baseVersion),
        ),
      )
      .returning();
    if (updated) return { ...result, status: "applied", note: toServerNote(updated) };
  } else {
    if (!current) return { ...result, status: "rejected", reason: "not_found" };
    if (!current.deletedAt) {
      return {
        ...result,
        status: "rejected",
        reason: "not_deleted",
        note: toServerNote(current),
      };
    }
    if (current.purgedAt) {
      return { ...result, status: "applied", note: toServerNote(current) };
    }

    const now = new Date();
    const seq = await nextSyncSeq(tx);
    const [purged] = await tx
      .update(notes)
      .set({
        title: "",
        content: "",
        tagIds: [],
        purgedAt: now,
        version: sql`${notes.version} + 1`,
        seq,
        updatedAt: now,
      })
      .where(
        and(
          eq(notes.id, operation.noteId),
          eq(notes.userId, userId),
          eq(notes.version, operation.baseVersion),
        ),
      )
      .returning();
    if (purged) {
      return { ...result, status: "applied", note: toServerNote(purged) };
    }
  }

  const latest = await findNote(tx, userId, operation.noteId);
  if (!latest) return { ...result, status: "rejected", reason: "not_found" };
  if (latest.purgedAt) {
    return { ...result, status: "rejected", reason: "purged" };
  }
  return { ...result, status: "conflict", note: toServerNote(latest) };
}

async function applyTag(
  tx: Transaction,
  userId: string,
  operation: Extract<SyncOperation, { entity: "tag" }>,
): Promise<OpResult> {
  const result = { operationId: operation.operationId };

  if (operation.action === "upsert") {
    const duplicate = await findDuplicateTag(
      tx,
      userId,
      operation.payload.name,
      operation.tagId,
    );
    if (duplicate) {
      return {
        ...result,
        status: "conflict",
        reason: "duplicate_name",
        tag: toServerTag(duplicate),
      };
    }

    if (operation.baseVersion === 0) {
      const seq = await nextSyncSeq(tx);
      const [created] = await tx
        .insert(tags)
        .values({
          id: operation.tagId,
          userId,
          name: operation.payload.name,
          color: operation.payload.color,
          version: 1,
          seq,
        })
        .onConflictDoNothing()
        .returning();
      if (created) return { ...result, status: "applied", tag: toServerTag(created) };
      const duplicateAfterInsert = await findDuplicateTag(
        tx,
        userId,
        operation.payload.name,
        operation.tagId,
      );
      if (duplicateAfterInsert) {
        return {
          ...result,
          status: "conflict",
          reason: "duplicate_name",
          tag: toServerTag(duplicateAfterInsert),
        };
      }
    }

    const now = new Date();
    const seq = await nextSyncSeq(tx);
    const [updated] = await tx
      .update(tags)
      .set({
        name: operation.payload.name,
        color: operation.payload.color,
        deletedAt: null,
        version: sql`${tags.version} + 1`,
        seq,
        updatedAt: now,
      })
      .where(
        and(
          eq(tags.id, operation.tagId),
          eq(tags.userId, userId),
          eq(tags.version, operation.baseVersion),
        ),
      )
      .returning();
    if (updated) return { ...result, status: "applied", tag: toServerTag(updated) };
  } else {
    const now = new Date();
    const seq = await nextSyncSeq(tx);
    const [updated] = await tx
      .update(tags)
      .set({
        deletedAt: now,
        version: sql`${tags.version} + 1`,
        seq,
        updatedAt: now,
      })
      .where(
        and(
          eq(tags.id, operation.tagId),
          eq(tags.userId, userId),
          eq(tags.version, operation.baseVersion),
        ),
      )
      .returning();
    if (updated) return { ...result, status: "applied", tag: toServerTag(updated) };
  }

  const latest = await findTag(tx, userId, operation.tagId);
  if (!latest) return { ...result, status: "rejected", reason: "not_found" };
  return { ...result, status: "conflict", tag: toServerTag(latest) };
}

async function applyFolder(
  tx: Transaction,
  userId: string,
  operation: Extract<SyncOperation, { entity: "folder" }>,
): Promise<OpResult> {
  const result = { operationId: operation.operationId };
  const current = await findFolder(tx, userId, operation.folderId);

  if (operation.action === "upsert") {
    if (
      current?.isDefault &&
      (!operation.payload.isDefault || operation.payload.name !== "默认空间")
    ) {
      return {
        ...result,
        status: "rejected",
        reason: "default_folder",
        folder: toServerFolder(current),
      };
    }

    const duplicate = await findDuplicateFolder(
      tx,
      userId,
      operation.payload.name,
      operation.payload.isDefault,
      operation.folderId,
    );
    if (duplicate) {
      return {
        ...result,
        status: "conflict",
        reason: duplicate.isDefault ? "duplicate_default" : "duplicate_name",
        folder: toServerFolder(duplicate),
      };
    }

    if (operation.baseVersion === 0) {
      const seq = await nextSyncSeq(tx);
      const [created] = await tx
        .insert(folders)
        .values({
          id: operation.folderId,
          userId,
          name: operation.payload.name,
          isDefault: operation.payload.isDefault,
          version: 1,
          seq,
        })
        .onConflictDoNothing()
        .returning();
      if (created) {
        return { ...result, status: "applied", folder: toServerFolder(created) };
      }
    }

    const now = new Date();
    const seq = await nextSyncSeq(tx);
    const [updated] = await tx
      .update(folders)
      .set({
        name: operation.payload.name,
        isDefault: operation.payload.isDefault,
        deletedAt: null,
        version: sql`${folders.version} + 1`,
        seq,
        updatedAt: now,
      })
      .where(
        and(
          eq(folders.id, operation.folderId),
          eq(folders.userId, userId),
          eq(folders.version, operation.baseVersion),
        ),
      )
      .returning();
    if (updated) {
      return { ...result, status: "applied", folder: toServerFolder(updated) };
    }
  } else {
    if (!current) return { ...result, status: "rejected", reason: "not_found" };
    if (current.isDefault) {
      return {
        ...result,
        status: "rejected",
        reason: "default_folder",
        folder: toServerFolder(current),
      };
    }

    const defaultFolder = await ensureDefaultFolder(tx, userId);
    if (!defaultFolder) {
      throw new Error("Could not initialize the user's default folder.");
    }
    if (current.version !== operation.baseVersion) {
      return { ...result, status: "conflict", folder: toServerFolder(current) };
    }
    const notesToMove = await tx
      .select()
      .from(notes)
      .where(
        and(
          eq(notes.userId, userId),
          eq(notes.folderId, current.id),
          isNull(notes.deletedAt),
          isNull(notes.purgedAt),
        ),
      );
    for (const note of notesToMove) {
      const seq = await nextSyncSeq(tx);
      await tx
        .update(notes)
        .set({
          folderId: defaultFolder.id,
          version: sql`${notes.version} + 1`,
          seq,
          updatedAt: new Date(),
        })
        .where(eq(notes.id, note.id));
    }

    const now = new Date();
    const seq = await nextSyncSeq(tx);
    const [deleted] = await tx
      .update(folders)
      .set({
        deletedAt: now,
        version: sql`${folders.version} + 1`,
        seq,
        updatedAt: now,
      })
      .where(
        and(
          eq(folders.id, operation.folderId),
          eq(folders.userId, userId),
          eq(folders.version, operation.baseVersion),
        ),
      )
      .returning();
    if (deleted) {
      return { ...result, status: "applied", folder: toServerFolder(deleted) };
    }
  }

  const latest = await findFolder(tx, userId, operation.folderId);
  if (!latest) return { ...result, status: "rejected", reason: "not_found" };
  return { ...result, status: "conflict", folder: toServerFolder(latest) };
}

function storedStatus(status: string): OpStatus {
  if (status === "applied" || status === "conflict" || status === "rejected") {
    return status;
  }
  throw new Error(`Unknown sync operation status in database: ${status}`);
}

function isDuplicateTagNameError(error: unknown) {
  const candidates: unknown[] = [error];
  if (typeof error === "object" && error !== null && "cause" in error) {
    candidates.push(error.cause);
  }

  return candidates.some(
    (candidate) =>
      typeof candidate === "object" &&
      candidate !== null &&
      "code" in candidate &&
      candidate.code === "23505" &&
      "constraint" in candidate &&
      candidate.constraint === "tags_user_active_name_idx",
  );
}

async function resultForSeenOperation(
  tx: Transaction,
  userId: string,
  operation: SyncOperation,
  seen: typeof syncOperations.$inferSelect,
): Promise<OpResult> {
  const result: OpResult = {
    operationId: operation.operationId,
    status: storedStatus(seen.status),
    reason: [
      "not_found",
      "duplicate_name",
      "duplicate_default",
      "default_folder",
      "not_deleted",
      "purged",
    ].includes(seen.reason ?? "")
      ? (seen.reason as OpResult["reason"])
      : undefined,
  };
  if (operation.entity === "tag") {
    const tagId =
      seen.reason === "duplicate_name"
        ? seen.resultEntityId ?? operation.tagId
        : operation.tagId;
    const current = await findTag(tx, userId, tagId);
    if (current) result.tag = toServerTag(current);
  } else if (operation.entity === "folder") {
    const folderId =
      seen.reason === "duplicate_default" || seen.reason === "duplicate_name"
        ? seen.resultEntityId ?? operation.folderId
        : operation.folderId;
    const current = await findFolder(tx, userId, folderId);
    if (current) result.folder = toServerFolder(current);
  } else {
    const current = await findNote(tx, userId, operation.noteId);
    if (current) result.note = toServerNote(current);
  }
  return result;
}

function duplicateFolderConstraint(error: unknown) {
  const candidates: unknown[] = [error];
  if (typeof error === "object" && error !== null && "cause" in error) {
    candidates.push(error.cause);
  }
  return candidates.find(
    (candidate) =>
      typeof candidate === "object" &&
      candidate !== null &&
      "code" in candidate &&
      candidate.code === "23505" &&
      "constraint" in candidate &&
      (candidate.constraint === "folders_user_active_name_idx" ||
        candidate.constraint === "folders_user_default_idx"),
  ) as { constraint: string } | undefined;
}

async function persistDuplicateTagConflict(
  userId: string,
  deviceId: string,
  operation: Extract<SyncOperation, { entity: "tag" }> & { action: "upsert" },
): Promise<OpResult> {
  return db.transaction(async (tx) => {
    const [claimed] = await tx
      .insert(syncOperations)
      .values({
        operationId: operation.operationId,
        userId,
        deviceId,
        entity: "tag",
        entityId: operation.tagId,
        status: "processing",
      })
      .onConflictDoNothing()
      .returning();

    if (!claimed) {
      const [seen] = await tx
        .select()
        .from(syncOperations)
        .where(
          and(
            eq(syncOperations.operationId, operation.operationId),
            eq(syncOperations.userId, userId),
          ),
        )
        .limit(1);
      if (!seen) {
        return {
          operationId: operation.operationId,
          status: "rejected",
          reason: "not_found",
        };
      }
      return resultForSeenOperation(tx, userId, operation, seen);
    }

    const duplicate = await findDuplicateTag(
      tx,
      userId,
      operation.payload.name,
      operation.tagId,
    );
    if (!duplicate) {
      throw new Error("Tag name uniqueness conflict had no matching active tag.");
    }

    const result: OpResult = {
      operationId: operation.operationId,
      status: "conflict",
      reason: "duplicate_name",
      tag: toServerTag(duplicate),
    };
    await tx
      .update(syncOperations)
      .set({
        status: result.status,
        reason: result.reason,
        resultEntityId: duplicate.id,
      })
      .where(eq(syncOperations.operationId, operation.operationId));
    return result;
  });
}

async function persistDuplicateFolderConflict(
  userId: string,
  deviceId: string,
  operation: Extract<SyncOperation, { entity: "folder" }> & {
    action: "upsert";
  },
  constraint: string,
): Promise<OpResult> {
  return db.transaction(async (tx) => {
    const [claimed] = await tx
      .insert(syncOperations)
      .values({
        operationId: operation.operationId,
        userId,
        deviceId,
        entity: "folder",
        entityId: operation.folderId,
        status: "processing",
      })
      .onConflictDoNothing()
      .returning();

    if (!claimed) {
      const [seen] = await tx
        .select()
        .from(syncOperations)
        .where(
          and(
            eq(syncOperations.operationId, operation.operationId),
            eq(syncOperations.userId, userId),
          ),
        )
        .limit(1);
      if (!seen) {
        return {
          operationId: operation.operationId,
          status: "rejected",
          reason: "not_found",
        };
      }
      return resultForSeenOperation(tx, userId, operation, seen);
    }

    const duplicate = await findDuplicateFolder(
      tx,
      userId,
      operation.payload.name,
      constraint === "folders_user_default_idx",
      operation.folderId,
    );
    if (!duplicate) {
      throw new Error("Folder uniqueness conflict had no matching active folder.");
    }

    const result: OpResult = {
      operationId: operation.operationId,
      status: "conflict",
      reason: duplicate.isDefault ? "duplicate_default" : "duplicate_name",
      folder: toServerFolder(duplicate),
    };
    await tx
      .update(syncOperations)
      .set({
        status: result.status,
        reason: result.reason,
        resultEntityId: duplicate.id,
      })
      .where(eq(syncOperations.operationId, operation.operationId));
    return result;
  });
}

export async function pushOperations(
  userId: string,
  deviceId: string,
  operations: SyncOperation[],
) {
  const results: OpResult[] = [];

  for (const operation of operations) {
    let result: OpResult;
    try {
      result = await db.transaction(async (tx) => {
        const [claimed] = await tx
          .insert(syncOperations)
          .values({
            operationId: operation.operationId,
            userId,
            deviceId,
            entity: operation.entity,
            entityId:
              operation.entity === "tag"
                ? operation.tagId
                : operation.entity === "note"
                  ? operation.noteId
                  : operation.folderId,
            status: "processing",
          })
          .onConflictDoNothing()
          .returning();

        if (!claimed) {
          const [seen] = await tx
            .select()
            .from(syncOperations)
            .where(
              and(
                eq(syncOperations.operationId, operation.operationId),
                eq(syncOperations.userId, userId),
              ),
            )
            .limit(1);
          if (!seen) {
            return {
              operationId: operation.operationId,
              status: "rejected",
              reason: "not_found",
            };
          }
          return resultForSeenOperation(tx, userId, operation, seen);
        }

        const applied =
          operation.entity === "tag"
            ? await applyTag(tx, userId, operation)
            : operation.entity === "note"
              ? await applyNote(tx, userId, operation)
              : await applyFolder(tx, userId, operation);

        await tx
          .update(syncOperations)
          .set({
            status: applied.status,
            reason: applied.reason ?? null,
            resultEntityId: applied.tag?.id ?? applied.folder?.id ?? null,
          })
          .where(eq(syncOperations.operationId, operation.operationId));
        return applied;
      });
    } catch (error) {
      if (
        operation.entity === "tag" &&
        operation.action === "upsert" &&
        isDuplicateTagNameError(error)
      ) {
        result = await persistDuplicateTagConflict(userId, deviceId, operation);
      } else if (
        operation.entity === "folder" &&
        operation.action === "upsert" &&
        duplicateFolderConstraint(error)
      ) {
        result = await persistDuplicateFolderConflict(
          userId,
          deviceId,
          operation,
          duplicateFolderConstraint(error)!.constraint,
        );
      } else {
        throw error;
      }
    }
    results.push(result);
  }

  await db
    .update(devices)
    .set({ lastSyncAt: new Date() })
    .where(and(eq(devices.id, deviceId), eq(devices.userId, userId)));

  return results;
}

export async function pullChanges(
  userId: string,
  cursor: number,
  limit: number,
): Promise<PullResponse> {
  const [noteRows, tagRows] = await Promise.all([
    db
      .select()
      .from(notes)
      .where(and(eq(notes.userId, userId), gt(notes.seq, cursor)))
      .orderBy(asc(notes.seq))
      .limit(limit + 1),
    db
      .select()
      .from(tags)
      .where(and(eq(tags.userId, userId), gt(tags.seq, cursor)))
      .orderBy(asc(tags.seq))
      .limit(limit + 1),
  ]);
  const folderRows = await db
    .select()
    .from(folders)
    .where(and(eq(folders.userId, userId), gt(folders.seq, cursor)))
    .orderBy(asc(folders.seq))
    .limit(limit + 1);
  const changes = [
    ...folderRows.map((row) => ({ kind: "folder" as const, seq: row.seq, row })),
    ...noteRows.map((row) => ({ kind: "note" as const, seq: row.seq, row })),
    ...tagRows.map((row) => ({ kind: "tag" as const, seq: row.seq, row })),
  ].sort((a, b) => a.seq - b.seq);
  const page = changes.slice(0, limit);
  const last = page.at(-1);

  return {
    folders: page
      .filter((change) => change.kind === "folder")
      .map((change) => toServerFolder(change.row)),
    notes: page
      .filter((change) => change.kind === "note")
      .map((change) => toServerNote(change.row)),
    tags: page
      .filter((change) => change.kind === "tag")
      .map((change) => toServerTag(change.row)),
    nextCursor: last?.seq ?? cursor,
    hasMore: changes.length > limit,
  };
}
