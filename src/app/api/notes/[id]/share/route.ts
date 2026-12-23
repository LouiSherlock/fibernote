import { and, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { notes } from "@/db/schema";
import { db } from "@/lib/db";
import { requireOwnedNote } from "@/lib/note-access";
import {
  createShareToken,
  hashSharePassword,
  isValidCustomShareToken,
  shareUrlFor,
} from "@/lib/share-link";
import { isValidSharePassword } from "@/lib/share-password";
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
    expiry: shareExpirySchema.optional(),
    customToken: z.string().trim().max(128).optional(),
  }),
  z.object({
    mode: z.literal("password"),
    password: z.string().refine(isValidSharePassword).optional(),
    expiry: shareExpirySchema.optional(),
    customToken: z.string().trim().max(128).optional(),
  }),
]);

function isUniqueViolation(error: unknown) {
  if (!error || typeof error !== "object") return false;
  const candidate = error as { code?: unknown; cause?: { code?: unknown } };
  return candidate.code === "23505" || candidate.cause?.code === "23505";
}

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
    password: note.sharePasswordText,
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
  const access = await requireOwnedNote(request, id);
  if (!access.ok) return access.response;

  return Response.json(responseFor(request, access.note), {
    headers: { "Cache-Control": "private, no-store" },
  });
}

export async function PUT(request: Request, { params }: RouteParams) {
  const { id } = await params;
  if (!noteIdSchema.safeParse(id).success) {
    return Response.json({ error: "invalid_note_id" }, { status: 400 });
  }
  const access = await requireOwnedNote(request, id);
  if (!access.ok) return access.response;

  const body: unknown = await request.json().catch(() => null);
  const parsed = shareSettingsSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "invalid_share_settings" }, { status: 400 });
  }

  const current = access.note;
  let nextExpiresAt: Date | null = null;
  let nextToken: string | null = null;
  if (parsed.data.mode !== "off") {
    if (parsed.data.expiry) {
      nextExpiresAt = resolveShareExpiry(parsed.data.expiry);
      if (!nextExpiresAt) {
        return Response.json({ error: "invalid_expiry" }, { status: 400 });
      }
    } else if (
      current.shareMode !== "off" &&
      current.shareExpiresAt &&
      !isShareExpired(current.shareExpiresAt)
    ) {
      // Keep the existing expiry when the caller did not modify it.
      nextExpiresAt = current.shareExpiresAt;
    } else {
      nextExpiresAt = resolveShareExpiry({ preset: "1d" });
    }

    const requestedToken = parsed.data.customToken;
    if (requestedToken === undefined) {
      nextToken = current.shareToken ?? createShareToken();
    } else if (requestedToken === "") {
      nextToken = createShareToken();
    } else {
      if (!isValidCustomShareToken(requestedToken)) {
        return Response.json(
          { error: "invalid_custom_token" },
          { status: 400 },
        );
      }
      const [conflict] = await db
        .select({ id: notes.id })
        .from(notes)
        .where(and(eq(notes.shareToken, requestedToken), ne(notes.id, id)))
        .limit(1);
      if (conflict) {
        return Response.json(
          { error: "share_token_taken" },
          { status: 409 },
        );
      }
      nextToken = requestedToken;
    }
  }
  let nextPassword: string | null = null;
  let nextPasswordText: string | null = null;
  if (parsed.data.mode === "password") {
    if (parsed.data.password) {
      nextPassword = await hashSharePassword(parsed.data.password);
      nextPasswordText = parsed.data.password;
    } else if (current.sharePasswordHash) {
      nextPassword = current.sharePasswordHash;
      nextPasswordText = current.sharePasswordText;
    } else {
      return Response.json(
        { error: "password_required" },
        { status: 400 },
      );
    }
  }

  let updated: typeof notes.$inferSelect | undefined;
  try {
    [updated] = await db
      .update(notes)
      .set({
        shareMode: parsed.data.mode,
        shareToken: nextToken,
        sharePasswordHash: nextPassword,
        sharePasswordText: nextPasswordText,
        shareExpiresAt: nextExpiresAt,
        shareUpdatedAt: new Date(),
      })
      .where(eq(notes.id, id))
      .returning();
  } catch (error) {
    if (isUniqueViolation(error)) {
      return Response.json({ error: "share_token_taken" }, { status: 409 });
    }
    throw error;
  }

  if (!updated) {
    return Response.json({ error: "note_not_found" }, { status: 404 });
  }
  return Response.json(responseFor(request, updated), {
    headers: { "Cache-Control": "private, no-store" },
  });
}
