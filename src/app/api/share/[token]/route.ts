import { eq } from "drizzle-orm";
import { user } from "@/db/auth-schema";
import { notes } from "@/db/schema";
import { db } from "@/lib/db";
import { isShareExpired } from "@/lib/share-expiry";
import { isValidShareToken } from "@/lib/share-link";
import { rateLimitUnavailableResponse } from "@/lib/rate-limit";
import { resolveClientIp, shareReadLimiter } from "@/lib/share-rate-limit";

type RouteParams = { params: Promise<{ token: string }> };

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
      shareMode: notes.shareMode,
      updatedAt: notes.updatedAt,
      deletedAt: notes.deletedAt,
      shareExpiresAt: notes.shareExpiresAt,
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
    return Response.json(
      {
        title: null,
        ownerName: null,
        mode: note.shareMode,
        requiresPassword: true,
        updatedAt: null,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  const [owner] = await db
    .select({ name: user.name })
    .from(user)
    .where(eq(user.id, note.ownerId))
    .limit(1);

  return Response.json(
    {
      title: note.title,
      ownerName: owner?.name ?? "一位用户",
      mode: note.shareMode,
      requiresPassword: false,
      updatedAt: note.updatedAt.toISOString(),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
