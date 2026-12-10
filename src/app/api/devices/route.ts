import { eq } from "drizzle-orm";
import { devices } from "@/db/schema";
import { deviceRequestSchema } from "@/lib/sync-schema";
import { db } from "@/lib/db";
import { requireUser, unauthorized } from "@/lib/session";

export async function POST(request: Request) {
  const user = await requireUser(request);
  if (!user) return unauthorized();

  const body: unknown = await request.json().catch(() => null);
  const parsed = deviceRequestSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      { error: "invalid_request", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  const [device] = await db
    .insert(devices)
    .values({ ...parsed.data, userId: user.id })
    .onConflictDoUpdate({
      target: devices.id,
      set: { name: parsed.data.name, platform: parsed.data.platform },
      setWhere: eq(devices.userId, user.id),
    })
    .returning({ id: devices.id });
  if (!device) {
    return Response.json({ error: "device_conflict" }, { status: 409 });
  }

  return Response.json({ ok: true });
}
