import {
  createHmac,
  randomBytes,
  scrypt,
  timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";

const scryptAsync = promisify(scrypt);
const UNLOCK_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export type ShareMode = "off" | "public" | "password";

export {
  SHARE_TOKEN_MIN_LENGTH,
  SHARE_TOKEN_MAX_LENGTH,
  isValidCustomShareToken,
  isValidShareToken,
} from "@/lib/share-token";

export function createShareToken() {
  return randomBytes(24).toString("base64url");
}

export async function hashSharePassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const derived = (await scryptAsync(password, salt, 64)) as Buffer;
  return `scrypt$${salt}$${derived.toString("hex")}`;
}

export async function verifySharePassword(
  password: string,
  stored: string | null,
) {
  if (!stored) return false;
  const [scheme, salt, digest] = stored.split("$");
  if (scheme !== "scrypt" || !salt || !digest) return false;
  const expected = Buffer.from(digest, "hex");
  const actual = (await scryptAsync(password, salt, expected.length)) as Buffer;
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

function signingSecret() {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret) {
    throw new Error("BETTER_AUTH_SECRET is required to sign share tokens.");
  }
  return secret;
}

interface UnlockPayload {
  noteId: string;
  shareToken: string;
  iat: number;
  exp: number;
}

function sign(body: string) {
  return createHmac("sha256", signingSecret()).update(body).digest("base64url");
}

export function createUnlockToken(
  payload: Omit<UnlockPayload, "exp" | "iat">,
) {
  const now = Date.now();
  const exp = now + UNLOCK_TTL_MS;
  const body = Buffer.from(
    JSON.stringify({ ...payload, iat: now, exp } satisfies UnlockPayload),
  ).toString("base64url");
  return {
    token: `${body}.${sign(body)}`,
    expiresAt: new Date(exp).toISOString(),
  };
}

export function verifyUnlockToken(
  token: string,
  noteId: string,
  shareToken: string,
  notBefore = 0,
) {
  const [body, signature] = token.split(".");
  if (!body || !signature) return false;

  const expected = Buffer.from(sign(body));
  const actual = Buffer.from(signature);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
    return false;
  }

  try {
    const payload = JSON.parse(
      Buffer.from(body, "base64url").toString("utf8"),
    ) as UnlockPayload;
    return (
      payload.noteId === noteId &&
      payload.shareToken === shareToken &&
      payload.iat >= notBefore &&
      payload.exp > Date.now()
    );
  } catch {
    return false;
  }
}

export function shareUrlFor(request: Request, token: string) {
  const origin = request.headers.get("origin");
  const isLocalDev =
    origin != null &&
    /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
  const base =
    (isLocalDev ? origin : undefined) ??
    process.env.BETTER_AUTH_URL ??
    origin ??
    new URL(request.url).origin;
  return new URL(`/share/${token}`, base).toString();
}
