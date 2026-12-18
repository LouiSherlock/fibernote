import { createHash } from "node:crypto";
import { getRedis } from "@/lib/redis";

const REDIS_INCREMENT_SCRIPT = `
local count = redis.call("INCR", KEYS[1])
if count == 1 then
  redis.call("PEXPIRE", KEYS[1], ARGV[1])
end
return { count, redis.call("PTTL", KEYS[1]) }
`;

export interface RateLimitCounterStore {
  increment(
    key: string,
    windowMs: number,
  ): Promise<{ count: number; ttlMs: number }>;
  delete(key: string): Promise<void>;
}

export interface RateLimitDecision {
  limited: boolean;
  retryAfter: number;
  remaining: number;
}

export class RateLimitStoreUnavailableError extends Error {
  readonly cause?: unknown;

  constructor(cause?: unknown) {
    super("Rate limit storage is unavailable.");
    this.name = "RateLimitStoreUnavailableError";
    this.cause = cause;
  }
}

export function createMemoryRateLimitStore(
  now: () => number = Date.now,
): RateLimitCounterStore {
  const entries = new Map<string, { count: number; resetAt: number }>();

  function pruneExpired(currentTime: number) {
    if (entries.size < 10_000) return;
    for (const [key, entry] of entries) {
      if (entry.resetAt <= currentTime) entries.delete(key);
    }
  }

  return {
    async increment(key, windowMs) {
      const currentTime = now();
      pruneExpired(currentTime);
      const entry = entries.get(key);
      if (!entry || entry.resetAt <= currentTime) {
        const next = { count: 1, resetAt: currentTime + windowMs };
        entries.set(key, next);
        return { count: next.count, ttlMs: windowMs };
      }

      entry.count += 1;
      return {
        count: entry.count,
        ttlMs: Math.max(0, entry.resetAt - currentTime),
      };
    },
    async delete(key) {
      entries.delete(key);
    },
  };
}

export interface RedisRateLimitClient {
  eval(
    script: string,
    numKeys: number,
    ...args: Array<string | number>
  ): Promise<unknown>;
  del(key: string): Promise<number>;
}

export function createRedisRateLimitStore(
  redis: RedisRateLimitClient,
): RateLimitCounterStore {
  return {
    async increment(key, windowMs) {
      try {
        const result = await redis.eval(
          REDIS_INCREMENT_SCRIPT,
          1,
          key,
          windowMs,
        );
        if (!Array.isArray(result) || result.length !== 2) {
          throw new RateLimitStoreUnavailableError();
        }
        const [count, ttlMs] = result.map(Number);
        if (
          !Number.isSafeInteger(count) ||
          count < 1 ||
          !Number.isFinite(ttlMs) ||
          ttlMs < 0
        ) {
          throw new RateLimitStoreUnavailableError();
        }
        return { count, ttlMs };
      } catch (error) {
        throw new RateLimitStoreUnavailableError(error);
      }
    },
    async delete(key) {
      try {
        await redis.del(key);
      } catch (error) {
        throw new RateLimitStoreUnavailableError(error);
      }
    },
  };
}

let localStore: RateLimitCounterStore | null = null;
let redisStore: RateLimitCounterStore | null = null;

function defaultStore() {
  const redis = getRedis();
  if (redis) {
    redisStore ??= createRedisRateLimitStore(redis);
    return redisStore;
  }

  if (process.env.NODE_ENV === "production") {
    throw new RateLimitStoreUnavailableError();
  }

  localStore ??= createMemoryRateLimitStore();
  return localStore;
}

function storageKey(namespace: string, identifier: string) {
  const digest = createHash("sha256").update(identifier).digest("hex");
  return `fibernote:rate:${namespace}:${digest}`;
}

export function createRateLimiter(options: {
  namespace: string;
  windowMs: number;
  maxAttempts: number;
  store?: RateLimitCounterStore;
}) {
  if (!Number.isSafeInteger(options.windowMs) || options.windowMs <= 0) {
    throw new RangeError("windowMs must be a positive integer.");
  }
  if (!Number.isSafeInteger(options.maxAttempts) || options.maxAttempts <= 0) {
    throw new RangeError("maxAttempts must be a positive integer.");
  }

  async function check(identifier: string): Promise<RateLimitDecision> {
    const result = await (options.store ?? defaultStore()).increment(
      storageKey(options.namespace, identifier),
      options.windowMs,
    );
    const limited = result.count > options.maxAttempts;
    return {
      limited,
      retryAfter: limited
        ? Math.max(1, Math.ceil(result.ttlMs / 1000))
        : 0,
      remaining: Math.max(0, options.maxAttempts - result.count),
    };
  }

  return {
    check,
    async hit(identifier: string) {
      return (await check(identifier)).limited;
    },
    async reset(identifier: string) {
      await (options.store ?? defaultStore()).delete(
        storageKey(options.namespace, identifier),
      );
    },
  };
}

export function rateLimitUnavailableResponse(error: unknown) {
  if (!(error instanceof RateLimitStoreUnavailableError)) return null;
  console.error("Rate limit storage is unavailable.");
  return Response.json(
    { error: "rate_limit_unavailable" },
    {
      status: 503,
      headers: {
        "Cache-Control": "no-store",
        "Retry-After": "5",
      },
    },
  );
}
