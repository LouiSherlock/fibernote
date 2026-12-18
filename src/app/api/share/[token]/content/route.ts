import { eq } from "drizzle-orm";
import { user } from "@/db/auth-schema";
import { notes } from "@/db/schema";
import { db } from "@/lib/db";
import { isShareExpired } from "@/lib/share-expiry";
import { isValidShareToken, verifyUnlockToken } from "@/lib/share-link";
import { rateLimitUnavailableResponse } from "@/lib/rate-limit";
import { resolveClientIp, shareReadLimiter } from "@/lib/share-rate-limit";

type RouteParams = { params: Promise<{ token: string }> };

function bearer(request: Request) {
  const header = request.headers.get("authorization");
  if (!header?.startsWith("Bearer ")) return null;
  return header.slice("Bearer ".length).trim();
}

export async function GET(request: Request, { params }: RouteParams) {
  const { token } = await params;
  if (!isValidShareToken(token)) {
    return Response.json({ error: "share_not_found" }, { status: 404 });
  }

  try {
    if (await shareReadLimiter.hit(resolveClientIp(request))) {
      return Response.json({ error: "too_many_requests" }, { status: 429 });
    }
  } catch (error) {
    const unavailable = rateLimitUnavailableResponse(error);
    if (unavailable) return unavailable;
    throw error;
  }

  const [note] = await db
    .select({
      id: notes.id,
      ownerId: notes.userId,
      title: notes.title,
      content: notes.content,
      shareMode: notes.shareMode,
      shareUpdatedAt: notes.shareUpdatedAt,
      shareExpiresAt: notes.shareExpiresAt,
      deletedAt: notes.deletedAt,
      updatedAt: notes.updatedAt,
    })
    .from(notes)
    .where(eq(notes.shareToken, token))
    .limit(1);

  if (!note || note.shareMode === "off" || note.deletedAt) {
    return Response.json({ error: "share_not_found" }, { status: 404 });
  }
  if (isShareExpired(note.shareExpiresAt)) {
    return Response.json({ error: "share_expired" }, { status: 410 });
  }

  if (note.shareMode === "password") {
    const unlock = bearer(request);
    if (
      !unlock ||
      !verifyUnlockToken(
        unlock,
        note.id,
        token,
        note.shareUpdatedAt?.getTime() ?? 0,
      )
    ) {
      return Response.json({ error: "password_required" }, { status: 401 });
    }
  }

  const [owner] = await db
    .select({ name: user.name })
    .from(user)
    .where(eq(user.id, note.ownerId))
    .limit(1);

  return Response.json(
    {
      title: note.title,
      content: note.content,
      ownerName: owner?.name ?? "一位用户",
      updatedAt: note.updatedAt.toISOString(),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
