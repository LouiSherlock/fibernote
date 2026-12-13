const WINDOW_MS = 10 * 60 * 1000;
const MAX_REQUESTS = 40;

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();

/**
 * Best-effort per-user limit for the shared provider key. A serverless
 * deployment may reset this map between instances; it still prevents a single
 * tab from looping requests.
 */
export function checkAiRateLimit(userId: string): {
  limited: boolean;
  retryAfter: number;
  remaining: number;
} {
  const now = Date.now();
  const bucket = buckets.get(userId);

  if (!bucket || bucket.resetAt <= now) {
    buckets.set(userId, { count: 1, resetAt: now + WINDOW_MS });
    return {
      limited: false,
      retryAfter: 0,
      remaining: MAX_REQUESTS - 1,
    };
  }

  if (bucket.count >= MAX_REQUESTS) {
    return {
      limited: true,
      retryAfter: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)),
      remaining: 0,
    };
  }

  bucket.count += 1;
  return {
    limited: false,
    retryAfter: 0,
    remaining: MAX_REQUESTS - bucket.count,
  };
}

/** Test helper: clears the in-memory buckets. */
export function resetAiRateLimit() {
  buckets.clear();
}
