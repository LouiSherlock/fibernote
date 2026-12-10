import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { devices } from "@/db/schema";
import { db } from "@/lib/db";
import {
  pushRequestSchema,
  syncOperationSchema,
  type OpResult,
  type SyncOperation,
} from "@/lib/sync-schema";
import { requireUser, unauthorized } from "@/lib/session";
import { pushOperations } from "@/lib/sync-server";

const operationIdSchema = z.string().uuid();

function operationIdOf(value: unknown) {
  if (typeof value !== "object" || value === null) return null;
  const operationId = (value as { operationId?: unknown }).operationId;
  const parsed = operationIdSchema.safeParse(operationId);
  return parsed.success ? parsed.data : null;
}

function entityKey(operation: SyncOperation) {
  if (operation.entity === "tag") return `tag:${operation.tagId}`;
  if (operation.entity === "note") return `note:${operation.noteId}`;
  return `folder:${operation.folderId}`;
}

export async function POST(request: Request) {
  const user = await requireUser(request);
  if (!user) return unauthorized();

  const body: unknown = await request.json().catch(() => null);
  const parsed = pushRequestSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      { error: "invalid_request", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  const [device] = await db
    .select({ id: devices.id })
    .from(devices)
    .where(
      and(
        eq(devices.id, parsed.data.deviceId),
        eq(devices.userId, user.id),
      ),
    )
    .limit(1);
  if (!device) {
    return Response.json({ error: "unknown_device" }, { status: 403 });
  }

  const results: Array<OpResult | undefined> = new Array(
    parsed.data.operations.length,
  );
  const validOperations: SyncOperation[] = [];
  const validPositions: number[] = [];
  const seenOperations = new Set<string>();
  const seenEntities = new Set<string>();

  for (const [index, rawOperation] of parsed.data.operations.entries()) {
    const operationId = operationIdOf(rawOperation);
    if (!operationId) {
      // Without a valid operationId the client cannot match this result back
      // to its outbox entry, so this envelope is unusable as a whole.
      return Response.json({ error: "invalid_operation_id" }, { status: 400 });
    }
    if (seenOperations.has(operationId)) {
      results[index] = {
        operationId,
        status: "rejected",
        reason: "invalid",
      };
      continue;
    }
    seenOperations.add(operationId);

    const operation = syncOperationSchema.safeParse(rawOperation);
    if (!operation.success) {
      results[index] = {
        operationId,
        status: "rejected",
        reason: "invalid",
      };
      continue;
    }

    const key = entityKey(operation.data);
    if (seenEntities.has(key)) {
      results[index] = {
        operationId,
        status: "rejected",
        reason: "invalid",
      };
      continue;
    }
    seenEntities.add(key);
    validOperations.push(operation.data);
    validPositions.push(index);
  }

  const validResults =
    validOperations.length > 0
      ? await pushOperations(user.id, parsed.data.deviceId, validOperations)
      : [];

  for (const [index, position] of validPositions.entries()) {
    results[position] = validResults[index];
  }

  return Response.json({ results });
}
