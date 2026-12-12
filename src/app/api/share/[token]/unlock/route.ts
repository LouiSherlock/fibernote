import { eq } from "drizzle-orm";
import { z } from "zod";
import { notes } from "@/db/schema";
import { db } from "@/lib/db";
import { isShareExpired } from "@/lib/share-expiry";
import {
  createUnlockToken,
  isValidShareToken,
  verifySharePassword,
} from "@/lib/share-link";
import {
  resolveClientIp,
  unlockClientLimiter,
  unlockTokenLimiter,
} from "@/lib/share-rate-limit";

const unlockSchema = z.object({
  password: z.string().min(1).max(128),
});

type RouteParams = { params: Promise<{ token: string }> };

export async function POST(request: Request, { params }: RouteParams) {
  const { token } = await params;
  if (!isValidShareToken(token)) {
    return Response.json({ error: "share_not_found" }, { status: 404 });
  }

  const clientKey = `${token}:${resolveClientIp(request)}`;
  if (unlockClientLimiter.hit(clientKey) || unlockTokenLimiter.hit(token)) {
    return Response.json({ error: "too_many_attempts" }, { status: 429 });
  }

  const body: unknown = await request.json().catch(() => null);
  const parsed = unlockSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "invalid_password" }, { status: 400 });
  }

  const [note] = await db
    .select({
      id: notes.id,
      shareMode: notes.shareMode,
      shareToken: notes.shareToken,
      sharePasswordHash: notes.sharePasswordHash,
      deletedAt: notes.deletedAt,
      shareExpiresAt: notes.shareExpiresAt,
    })
    .from(notes)
    .where(eq(notes.shareToken, token))
    .limit(1);

  if (!note || note.shareMode !== "password" || note.deletedAt) {
    return Response.json({ error: "share_not_found" }, { status: 404 });
  }
  if (isShareExpired(note.shareExpiresAt)) {
    return Response.json({ error: "share_expired" }, { status: 410 });
  }

  const valid = await verifySharePassword(
    parsed.data.password,
    note.sharePasswordHash,
  );
  if (!valid) {
    return Response.json({ error: "invalid_password" }, { status: 401 });
  }

  unlockClientLimiter.reset(clientKey);
  unlockTokenLimiter.reset(token);
  return Response.json(
    createUnlockToken({ noteId: note.id, shareToken: token }),
    { headers: { "Cache-Control": "no-store" } },
  );
}
