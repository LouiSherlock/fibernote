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
        notes: typeof import("@/db/schema").notes;
        tags: typeof import("@/db/schema").tags;
        pushOperations: typeof import("@/lib/sync-server").pushOperations;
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
      notes: schema.notes,
      tags: schema.tags,
      pushOperations: syncServer.pushOperations,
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
