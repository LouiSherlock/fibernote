import { eq } from "drizzle-orm";
import { z } from "zod";
import { user } from "@/db/auth-schema";
import { notes } from "@/db/schema";
import { db } from "@/lib/db";
import { isShareExpired } from "@/lib/share-expiry";

const tokenSchema = z.string().min(10).max(128);

type RouteParams = { params: Promise<{ token: string }> };

export async function GET(_request: Request, { params }: RouteParams) {
  const { token } = await params;
  if (!tokenSchema.safeParse(token).success) {
    return Response.json({ error: "share_not_found" }, { status: 404 });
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
      requiresPassword: note.shareMode === "password",
      updatedAt: note.updatedAt.toISOString(),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
