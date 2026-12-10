import { requireUser, unauthorized } from "@/lib/session";
import { pullChanges } from "@/lib/sync-server";

export async function GET(request: Request) {
  const user = await requireUser(request);
  if (!user) return unauthorized();

  const params = new URL(request.url).searchParams;
  const cursorParam = params.get("cursor") ?? "0";
  const limitParam = params.get("limit") ?? "200";
  const cursor = Number(cursorParam);
  const limit = Number(limitParam);
  if (!Number.isSafeInteger(cursor) || cursor < 0) {
    return Response.json({ error: "invalid_cursor" }, { status: 400 });
  }
  if (!Number.isSafeInteger(limit) || limit < 1) {
    return Response.json({ error: "invalid_limit" }, { status: 400 });
  }

  return Response.json(
    await pullChanges(user.id, cursor, Math.min(limit, 500)),
  );
}
