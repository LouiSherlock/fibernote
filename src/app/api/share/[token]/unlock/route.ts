import { eq } from "drizzle-orm";
import { z } from "zod";
import { notes } from "@/db/schema";
import { db } from "@/lib/db";
import { isShareExpired } from "@/lib/share-expiry";
import {
  createUnlockToken,
  verifySharePassword,
} from "@/lib/share-link";

const tokenSchema = z.string().min(10).max(128);
const unlockSchema = z.object({
  password: z.string().min(1).max(128),
});

const attempts = new Map<string, { count: number; resetAt: number }>();
const WINDOW_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 10;

function clientKey(request: Request, token: string) {
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    request.headers.get("x-real-ip") ??
    "unknown";
  return `${token}:${ip}`;
}

function hitLimit(key: string) {
  const now = Date.now();
  const entry = attempts.get(key);
  if (!entry || entry.resetAt < now) {
    attempts.set(key, { count: 1, resetAt: now + WINDOW_MS });
    return false;
  }
  entry.count += 1;
  return entry.count > MAX_ATTEMPTS;
}

type RouteParams = { params: Promise<{ token: string }> };

export async function POST(request: Request, { params }: RouteParams) {
  const { token } = await params;
  if (!tokenSchema.safeParse(token).success) {
    return Response.json({ error: "share_not_found" }, { status: 404 });
  }

  const key = clientKey(request, token);
  if (hitLimit(key)) {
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

  attempts.delete(key);
  return Response.json(
    createUnlockToken({ noteId: note.id, shareToken: token }),
    { headers: { "Cache-Control": "no-store" } },
  );
}
