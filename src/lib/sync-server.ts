import { and, asc, eq, gt, inArray, isNull, ne, sql } from "drizzle-orm";
import type { OpResult, OpStatus, PullResponse, ServerNote, ServerTag, SyncOperation } from "@/lib/sync-schema";
import { devices, notes, syncOperations, tags } from "@/db/schema";
import { db } from "@/lib/db";

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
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
    title: row.title,
    content: row.content,
    contentType: "markdown",
    tagIds: row.tagIds,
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
  } else {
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
  }

  const latest = await findNote(tx, userId, operation.noteId);
  if (!latest) return { ...result, status: "rejected", reason: "not_found" };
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
    reason:
      seen.reason === "not_found" || seen.reason === "duplicate_name"
        ? seen.reason
        : undefined,
  };
  if (operation.entity === "tag") {
    const tagId =
      seen.reason === "duplicate_name"
        ? seen.resultEntityId ?? operation.tagId
        : operation.tagId;
    const current = await findTag(tx, userId, tagId);
    if (current) result.tag = toServerTag(current);
  } else {
    const current = await findNote(tx, userId, operation.noteId);
    if (current) result.note = toServerNote(current);
  }
  return result;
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
                : operation.noteId,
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
            : await applyNote(tx, userId, operation);

        await tx
          .update(syncOperations)
          .set({
            status: applied.status,
            reason: applied.reason ?? null,
            resultEntityId: applied.tag?.id ?? null,
          })
          .where(eq(syncOperations.operationId, operation.operationId));
        return applied;
      });
    } catch (error) {
      if (
        operation.entity !== "tag" ||
        operation.action !== "upsert" ||
        !isDuplicateTagNameError(error)
      ) {
        throw error;
      }
      result = await persistDuplicateTagConflict(userId, deviceId, operation);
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
  const changes = [
    ...noteRows.map((row) => ({ kind: "note" as const, seq: row.seq, row })),
    ...tagRows.map((row) => ({ kind: "tag" as const, seq: row.seq, row })),
  ].sort((a, b) => a.seq - b.seq);
  const page = changes.slice(0, limit);
  const last = page.at(-1);

  return {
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
