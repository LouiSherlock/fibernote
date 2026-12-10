import { and, eq } from "drizzle-orm";
import { devices } from "@/db/schema";
import { db } from "@/lib/db";
import { pushRequestSchema } from "@/lib/sync-schema";
import { requireUser, unauthorized } from "@/lib/session";
import { pushOperations } from "@/lib/sync-server";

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

  const results = await pushOperations(
    user.id,
    parsed.data.deviceId,
    parsed.data.operations,
  );
  return Response.json({ results });
}
