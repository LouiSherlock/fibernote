interface RateLimitEntry {
  count: number;
  resetAt: number;
}

export interface RateLimiter {
  hit: (key: string, now?: number) => boolean;
  reset: (key: string) => void;
}

const MAX_MAP_SIZE = 10_000;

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

export function createRateLimiter(options: {
  windowMs: number;
  maxAttempts: number;
}): RateLimiter {
  const entries = new Map<string, RateLimitEntry>();

  function pruneExpired(now: number) {
    if (entries.size < MAX_MAP_SIZE) return;
    for (const [key, entry] of entries) {
      if (entry.resetAt <= now) {
        entries.delete(key);
      }
    }
  }

  return {
    hit(key: string, now = Date.now()) {
      pruneExpired(now);
      const entry = entries.get(key);
      if (!entry || entry.resetAt <= now) {
        entries.set(key, { count: 1, resetAt: now + options.windowMs });
        return false;
      }
      entry.count += 1;
      return entry.count > options.maxAttempts;
    },
    reset(key: string) {
      entries.delete(key);
    },
  };
}

export const unlockClientLimiter = createRateLimiter({
  windowMs: 10 * 60 * 1000,
  maxAttempts: 10,
});

export const unlockTokenLimiter = createRateLimiter({
  windowMs: 10 * 60 * 1000,
  maxAttempts: 30,
});

export const shareReadLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  maxAttempts: 60,
});
