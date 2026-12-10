import { eq } from "drizzle-orm";
import { z } from "zod";
import { notes } from "@/db/schema";
import { db } from "@/lib/db";
import { isShareExpired } from "@/lib/share-expiry";
import { verifyUnlockToken } from "@/lib/share-link";

const tokenSchema = z.string().min(10).max(128);

type RouteParams = { params: Promise<{ token: string }> };

function bearer(request: Request) {
  const header = request.headers.get("authorization");
  if (!header?.startsWith("Bearer ")) return null;
  return header.slice("Bearer ".length).trim();
}

export async function GET(request: Request, { params }: RouteParams) {
  const { token } = await params;
  if (!tokenSchema.safeParse(token).success) {
    return Response.json({ error: "share_not_found" }, { status: 404 });
  }

  const [note] = await db
    .select({
      id: notes.id,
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
    const unlock =
      bearer(request) ??
      new URL(request.url).searchParams.get("unlock");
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

  return Response.json(
    {
      title: note.title,
      content: note.content,
      updatedAt: note.updatedAt.toISOString(),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
