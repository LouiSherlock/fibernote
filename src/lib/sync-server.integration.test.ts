import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, eq, isNull, sql } from "drizzle-orm";
import type { SyncOperation } from "@/lib/sync-schema";

const testDatabaseUrl = process.env.NEON_TEST_DATABASE_URL;

describe.skipIf(!testDatabaseUrl)("Neon sync operations", () => {
  let context:
    | {
        db: typeof import("@/lib/db").db;
        user: typeof import("@/db/auth-schema").user;
        devices: typeof import("@/db/schema").devices;
        folders: typeof import("@/db/schema").folders;
        notes: typeof import("@/db/schema").notes;
        tags: typeof import("@/db/schema").tags;
        pushOperations: typeof import("@/lib/sync-server").pushOperations;
        pullChanges: typeof import("@/lib/sync-server").pullChanges;
        userId: string;
        deviceId: string;
      }
    | undefined;

  beforeAll(async () => {
    if (!testDatabaseUrl) {
      throw new Error("NEON_TEST_DATABASE_URL is required for these tests.");
    }
    process.env.DATABASE_URL_POOLED = testDatabaseUrl;

    const [dbModule, authSchema, schema, syncServer] = await Promise.all([
      import("@/lib/db"),
      import("@/db/auth-schema"),
      import("@/db/schema"),
      import("@/lib/sync-server"),
    ]);
    const userId = crypto.randomUUID();
    const deviceId = crypto.randomUUID();
    context = {
      db: dbModule.db,
      user: authSchema.user,
      devices: schema.devices,
      folders: schema.folders,
      notes: schema.notes,
      tags: schema.tags,
      pushOperations: syncServer.pushOperations,
      pullChanges: syncServer.pullChanges,
      userId,
      deviceId,
    };

    const now = new Date();
    await context.db.insert(context.user).values({
      id: userId,
      name: "Sync integration test",
      email: `sync-test-${userId}@example.invalid`,
      emailVerified: false,
      createdAt: now,
      updatedAt: now,
    });
    await context.db.insert(context.devices).values({
      id: deviceId,
      userId,
      name: "Integration test",
      platform: "web",
    });
  });

  afterAll(async () => {
    if (context) {
      await context.db
        .delete(context.user)
        .where(eq(context.user.id, context.userId));
    }
  });

  it("replays an operationId without applying a note twice", async () => {
    if (!context) throw new Error("Integration test setup did not complete.");
    const operation: SyncOperation = {
      operationId: crypto.randomUUID(),
      entity: "note",
      noteId: crypto.randomUUID(),
      action: "upsert",
      baseVersion: 0,
      payload: {
        title: "Idempotency test",
        content: "Applied once",
        contentType: "markdown",
        tagIds: [],
      },
    };

    const first = await context.pushOperations(context.userId, context.deviceId, [
      operation,
    ]);
    const replay = await context.pushOperations(
      context.userId,
      context.deviceId,
      [operation],
    );
    const stored = await context.db
      .select()
      .from(context.notes)
      .where(eq(context.notes.id, operation.noteId));

    expect(first[0]).toMatchObject({ status: "applied", note: { version: 1 } });
    expect(replay[0]).toMatchObject({
      operationId: operation.operationId,
      status: "applied",
      note: { version: 1 },
    });
    expect(stored).toHaveLength(1);
    expect(stored[0].version).toBe(1);
    const defaultFolder = await context.db
      .select()
      .from(context.folders)
      .where(eq(context.folders.id, stored[0].folderId));
    expect(defaultFolder[0]).toMatchObject({
      name: "默认空间",
      isDefault: true,
    });
  });

  it("moves deleted notes to trash, restores them, and keeps a purge tombstone", async () => {
    if (!context) throw new Error("Integration test setup did not complete.");
    const noteId = crypto.randomUUID();
    const createOperation: SyncOperation = {
      operationId: crypto.randomUUID(),
      entity: "note",
      noteId,
      action: "upsert",
      baseVersion: 0,
      payload: {
        title: "Trash lifecycle",
        content: "Restore, then purge",
        contentType: "markdown",
        tagIds: [],
      },
    };
    const [created] = await context.pushOperations(context.userId, context.deviceId, [
      createOperation,
    ]);
    expect(created).toMatchObject({ status: "applied", note: { version: 1 } });

    const [deleted] = await context.pushOperations(context.userId, context.deviceId, [
      {
        operationId: crypto.randomUUID(),
        entity: "note",
        noteId,
        action: "delete",
        baseVersion: 1,
      },
    ]);
    expect(deleted).toMatchObject({
      status: "applied",
      note: { version: 2, deletedAt: expect.any(String), purgedAt: null },
    });

    const [restored] = await context.pushOperations(
      context.userId,
      context.deviceId,
      [
        {
          operationId: crypto.randomUUID(),
          entity: "note",
          noteId,
          action: "upsert",
          baseVersion: 2,
          payload: {
            folderId: deleted.note!.folderId,
            title: "Trash lifecycle",
            content: "Restored",
            contentType: "markdown",
            tagIds: [],
          },
        },
      ],
    );
    expect(restored).toMatchObject({
      status: "applied",
      note: { version: 3, deletedAt: null },
    });

    const [deletedAgain] = await context.pushOperations(
      context.userId,
      context.deviceId,
      [
        {
          operationId: crypto.randomUUID(),
          entity: "note",
          noteId,
          action: "delete",
          baseVersion: 3,
        },
      ],
    );
    expect(deletedAgain).toMatchObject({ status: "applied", note: { version: 4 } });

    const [purged] = await context.pushOperations(context.userId, context.deviceId, [
      {
        operationId: crypto.randomUUID(),
        entity: "note",
        noteId,
        action: "purge",
        baseVersion: 4,
      },
    ]);
    const [stored] = await context.db
      .select()
      .from(context.notes)
      .where(eq(context.notes.id, noteId));
    const pulled = await context.pullChanges(context.userId, 0, 500);

    expect(purged).toMatchObject({
      status: "applied",
      note: { version: 5, purgedAt: expect.any(String) },
    });
    expect(stored).toMatchObject({ title: "", content: "", tagIds: [], version: 5 });
    expect(stored.purgedAt).toBeInstanceOf(Date);
    expect(pulled.notes.find((note) => note.id === noteId)).toMatchObject({
      purgedAt: expect.any(String),
      deletedAt: expect.any(String),
    });
    expect(pulled.folders.length).toBeGreaterThan(0);
  });

  it("moves active notes to the default folder when a folder is deleted", async () => {
    if (!context) throw new Error("Sync integration test setup did not complete.");
    const folderId = crypto.randomUUID();
    const noteId = crypto.randomUUID();
    const [createdFolder] = await context.pushOperations(
      context.userId,
      context.deviceId,
      [
        {
          operationId: crypto.randomUUID(),
          entity: "folder",
          folderId,
          action: "upsert",
          baseVersion: 0,
          payload: { name: "To delete", isDefault: false },
        },
      ],
    );
    expect(createdFolder).toMatchObject({
      status: "applied",
      folder: { id: folderId, version: 1 },
    });

    const [createdNote] = await context.pushOperations(
      context.userId,
      context.deviceId,
      [
        {
          operationId: crypto.randomUUID(),
          entity: "note",
          noteId,
          action: "upsert",
          baseVersion: 0,
          payload: {
            folderId,
            title: "Move with folder",
            content: "Keep me",
            contentType: "markdown",
            tagIds: [],
          },
        },
      ],
    );
    expect(createdNote).toMatchObject({ status: "applied", note: { folderId } });

    const [deletedFolder] = await context.pushOperations(
      context.userId,
      context.deviceId,
      [
        {
          operationId: crypto.randomUUID(),
          entity: "folder",
          folderId,
          action: "delete",
          baseVersion: 1,
        },
      ],
    );
    const [storedNote] = await context.db
      .select()
      .from(context.notes)
      .where(eq(context.notes.id, noteId));
    const [defaultFolder] = await context.db
      .select()
      .from(context.folders)
      .where(
        and(
          eq(context.folders.userId, context.userId),
          eq(context.folders.isDefault, true),
          isNull(context.folders.deletedAt),
        ),
      );

    expect(deletedFolder).toMatchObject({
      status: "applied",
      folder: { id: folderId, deletedAt: expect.any(String) },
    });
    expect(defaultFolder).toBeDefined();
    expect(storedNote.folderId).toBe(defaultFolder.id);
  });

  it("keeps concurrent case-insensitive duplicate tags unique and persists the conflict", async () => {
    if (!context) throw new Error("Integration test setup did not complete.");
    const name = `Concurrent-${crypto.randomUUID()}`;
    const operations: SyncOperation[] = [
      {
        operationId: crypto.randomUUID(),
        entity: "tag",
        tagId: crypto.randomUUID(),
        action: "upsert",
        baseVersion: 0,
        payload: { name, color: null },
      },
      {
        operationId: crypto.randomUUID(),
        entity: "tag",
        tagId: crypto.randomUUID(),
        action: "upsert",
        baseVersion: 0,
        payload: { name: name.toUpperCase(), color: null },
      },
    ];

    const results = await Promise.all(
      operations.map(async (operation) => {
        const [result] = await context!.pushOperations(
          context!.userId,
          context!.deviceId,
          [operation],
        );
        return { operation, result };
      }),
    );
    const applied = results.find((entry) => entry.result.status === "applied");
    const conflict = results.find(
      (entry) => entry.result.reason === "duplicate_name",
    );
    const activeTags = await context.db
      .select()
      .from(context.tags)
      .where(
        and(
          eq(context.tags.userId, context.userId),
          isNull(context.tags.deletedAt),
          sql`lower(${context.tags.name}) = lower(${name})`,
        ),
      );

    expect(applied).toBeDefined();
    expect(conflict?.result).toMatchObject({
      status: "conflict",
      reason: "duplicate_name",
      tag: { id: applied?.result.tag?.id },
    });
    expect(activeTags).toHaveLength(1);

    const replay = await context.pushOperations(
      context.userId,
      context.deviceId,
      [conflict!.operation],
    );
    expect(replay[0]).toMatchObject({
      status: "conflict",
      reason: "duplicate_name",
      tag: { id: applied?.result.tag?.id },
    });
  });
});
