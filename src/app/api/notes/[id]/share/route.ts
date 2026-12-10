import { eq } from "drizzle-orm";
import { z } from "zod";
import { notes } from "@/db/schema";
import { db } from "@/lib/db";
import { requireNoteAccess } from "@/lib/note-access";
import {
  createShareToken,
  hashSharePassword,
  shareUrlFor,
} from "@/lib/share-link";
import {
  isShareExpired,
  resolveShareExpiry,
  shareExpirySchema,
} from "@/lib/share-expiry";

const noteIdSchema = z.string().uuid();

const shareSettingsSchema = z.discriminatedUnion("mode", [
  z.object({ mode: z.literal("off") }),
  z.object({
    mode: z.literal("public"),
    expiry: shareExpirySchema,
  }),
  z.object({
    mode: z.literal("password"),
    password: z.string().min(4).max(128).optional(),
    expiry: shareExpirySchema,
  }),
]);

type RouteParams = { params: Promise<{ id: string }> };

function responseFor(
  request: Request,
  note: typeof notes.$inferSelect,
) {
  return {
    mode: note.shareMode,
    token: note.shareMode === "off" ? null : note.shareToken,
    shareUrl:
      note.shareMode !== "off" && note.shareToken
        ? shareUrlFor(request, note.shareToken)
        : null,
    hasPassword: Boolean(note.sharePasswordHash),
    updatedAt: note.shareUpdatedAt?.toISOString() ?? null,
    expiresAt: note.shareMode === "off"
      ? null
      : (note.shareExpiresAt?.toISOString() ?? null),
    isExpired:
      note.shareMode !== "off" && isShareExpired(note.shareExpiresAt),
  };
}

export async function GET(request: Request, { params }: RouteParams) {
  const { id } = await params;
  if (!noteIdSchema.safeParse(id).success) {
    return Response.json({ error: "invalid_note_id" }, { status: 400 });
  }
  const access = await requireNoteAccess(request, id, "manage");
  if (!access.ok) return access.response;

  return Response.json(responseFor(request, access.note));
}

export async function PUT(request: Request, { params }: RouteParams) {
  const { id } = await params;
  if (!noteIdSchema.safeParse(id).success) {
    return Response.json({ error: "invalid_note_id" }, { status: 400 });
  }
  const access = await requireNoteAccess(request, id, "manage");
  if (!access.ok) return access.response;

  const body: unknown = await request.json().catch(() => null);
  const parsed = shareSettingsSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "invalid_share_settings" }, { status: 400 });
  }

  const current = access.note;
  let nextExpiresAt: Date | null = null;
  if (parsed.data.mode !== "off") {
    nextExpiresAt = resolveShareExpiry(parsed.data.expiry);
    if (!nextExpiresAt) {
      return Response.json({ error: "invalid_expiry" }, { status: 400 });
    }
  }
  const nextToken =
    parsed.data.mode === "off"
      ? null
      : (current.shareToken ?? createShareToken());
  let nextPassword: string | null = null;
  if (parsed.data.mode === "password") {
    if (parsed.data.password) {
      nextPassword = await hashSharePassword(parsed.data.password);
    } else if (current.sharePasswordHash) {
      nextPassword = current.sharePasswordHash;
    } else {
      return Response.json(
        { error: "password_required" },
        { status: 400 },
      );
    }
  }

  const [updated] = await db
    .update(notes)
    .set({
      shareMode: parsed.data.mode,
      shareToken: nextToken,
      sharePasswordHash: nextPassword,
      shareExpiresAt: nextExpiresAt,
      shareUpdatedAt: new Date(),
    })
    .where(eq(notes.id, id))
    .returning();

  if (!updated) {
    return Response.json({ error: "note_not_found" }, { status: 404 });
  }
  return Response.json(responseFor(request, updated));
}
