import { createRateLimiter } from "@/lib/rate-limit";

export { createRateLimiter };

type HeaderSource = { get: (name: string) => string | null };

export function resolveClientIpFromHeaders(headers: HeaderSource): string {
  const platformIp =
    headers.get("x-vercel-forwarded-for")?.split(",").at(-1)?.trim() ??
    headers.get("cf-connecting-ip")?.trim() ??
    headers.get("fly-client-ip")?.trim();
  if (platformIp) return platformIp;

  // Use the rightmost entry appended by the trusted reverse proxy rather than
  // the client-controlled leftmost hop.
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const hops = forwarded
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean);
    const rightmost = hops.at(-1);
    if (rightmost) return rightmost;
  }

  const realIp = headers.get("x-real-ip")?.trim();
  return realIp || "unknown";
}

export function resolveClientIp(request: Request): string {
  return resolveClientIpFromHeaders(request.headers);
}

export const UNLOCK_CLIENT_WINDOW_MS = 10 * 60 * 1000;
export const UNLOCK_CLIENT_MAX_ATTEMPTS = 10;
export const UNLOCK_TOKEN_GLOBAL_MAX_ATTEMPTS = 300;

export const unlockClientLimiter = createRateLimiter({
  namespace: "share-unlock-client",
  windowMs: UNLOCK_CLIENT_WINDOW_MS,
  maxAttempts: UNLOCK_CLIENT_MAX_ATTEMPTS,
});

// Keep a much looser global ceiling so one attacker cannot lock a share out
// with a handful of requests from a single IP.
export const unlockTokenLimiter = createRateLimiter({
  namespace: "share-unlock-token",
  windowMs: UNLOCK_CLIENT_WINDOW_MS,
  maxAttempts: UNLOCK_TOKEN_GLOBAL_MAX_ATTEMPTS,
});

export const shareReadLimiter = createRateLimiter({
  namespace: "share-read-ip",
  windowMs: 60 * 1000,
  maxAttempts: 60,
});
