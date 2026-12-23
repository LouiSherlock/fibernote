import { isIP } from "node:net";
import { createRateLimiter } from "@/lib/rate-limit";

export { createRateLimiter };

type HeaderSource = { get: (name: string) => string | null };

export type IpProxyMode = "vercel" | "cloudflare" | "none";

function resolveProxyMode(): IpProxyMode {
  const configured = process.env.IP_PROXY_MODE?.trim().toLowerCase();
  if (configured === "vercel" || configured === "cloudflare" || configured === "none") {
    return configured;
  }
  return process.env.VERCEL ? "vercel" : "none";
}

function validIp(value: string | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  return isIP(trimmed) !== 0 ? trimmed : null;
}

/**
 * Resolves the client IP only from headers the current deployment can trust:
 * platform-specific headers are read only in their own platform mode so a
 * client cannot spoof them on another host, and forwarded IPs must parse as IPs.
 */
export function resolveClientIpFromHeaders(
  headers: HeaderSource,
  options: { proxyMode?: IpProxyMode } = {},
): string {
  const mode = options.proxyMode ?? resolveProxyMode();

  if (mode === "vercel") {
    const hops = headers
      .get("x-vercel-forwarded-for")
      ?.split(",")
      .map((part) => validIp(part))
      .filter((ip): ip is string => ip !== null);
    const last = hops?.at(-1);
    if (last) return last;
  } else if (mode === "cloudflare") {
    const cfIp = validIp(headers.get("cf-connecting-ip") ?? undefined);
    if (cfIp) return cfIp;
  }

  // Use the rightmost entry appended by the trusted reverse proxy rather than
  // the client-controlled leftmost hop; reject malformed rightmost entries.
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const hops = forwarded.split(",").map((part) => part.trim()).filter(Boolean);
    const rightmost = validIp(hops.at(-1));
    if (rightmost) return rightmost;
  }

  const realIp = validIp(headers.get("x-real-ip") ?? undefined);
  if (realIp) return realIp;
  return process.env.NODE_ENV === "production" ? "unknown" : "127.0.0.1";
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
