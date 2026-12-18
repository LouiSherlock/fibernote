import { describe, expect, it } from "vitest";
import {
  createMemoryRateLimitStore,
  createRedisRateLimitStore,
  createRateLimiter,
  type RateLimitCounterStore,
  type RedisRateLimitClient,
} from "@/lib/rate-limit";

describe("createRateLimiter", () => {
  it("allows the limit, blocks the next request, and expires the bucket", async () => {
    let now = 1_000;
    const store = createMemoryRateLimitStore(() => now);
    const limiter = createRateLimiter({
      namespace: "test",
      windowMs: 1_000,
      maxAttempts: 2,
      store,
    });

    expect(await limiter.check("user-1")).toMatchObject({
      limited: false,
      remaining: 1,
    });
    expect(await limiter.check("user-1")).toMatchObject({
      limited: false,
      remaining: 0,
    });
    expect(await limiter.check("user-1")).toMatchObject({
      limited: true,
      retryAfter: 1,
      remaining: 0,
    });

    now = 2_000;
    expect(await limiter.check("user-1")).toMatchObject({
      limited: false,
      remaining: 1,
    });
  });

  it("isolates namespaces and identifiers, and can reset one bucket", async () => {
    const store = createMemoryRateLimitStore();
    const first = createRateLimiter({
      namespace: "first",
      windowMs: 1_000,
      maxAttempts: 1,
      store,
    });
    const second = createRateLimiter({
      namespace: "second",
      windowMs: 1_000,
      maxAttempts: 1,
      store,
    });

    expect(await first.hit("same-id")).toBe(false);
    expect(await first.hit("same-id")).toBe(true);
    expect(await first.hit("other-id")).toBe(false);
    expect(await second.hit("same-id")).toBe(false);

    await first.reset("same-id");
    expect(await first.hit("same-id")).toBe(false);
  });

  it("shares a bucket between limiter instances with the same namespace", async () => {
    const store = createMemoryRateLimitStore();
    const first = createRateLimiter({
      namespace: "shared",
      windowMs: 1_000,
      maxAttempts: 1,
      store,
    });
    const second = createRateLimiter({
      namespace: "shared",
      windowMs: 1_000,
      maxAttempts: 1,
      store,
    });

    expect(await first.hit("user-1")).toBe(false);
    expect(await second.hit("user-1")).toBe(true);
  });

  it("uses one atomic Redis script and hashes identifiers before storage", async () => {
    let receivedKey = "";
    let receivedScript = "";
    let receivedWindow = 0;
    let receivedNumKeys = 0;
    const redis: RedisRateLimitClient = {
      async eval(script, numKeys, ...args) {
        receivedScript = script;
        receivedNumKeys = numKeys;
        receivedKey = String(args[0] ?? "");
        receivedWindow = Number(args[1]);
        return [2, 750];
      },
      async del() {
        return 1;
      },
    };
    const limiter = createRateLimiter({
      namespace: "shared",
      windowMs: 1_000,
      maxAttempts: 1,
      store: createRedisRateLimitStore(redis),
    });

    expect(await limiter.check("private-user-id")).toMatchObject({
      limited: true,
      retryAfter: 1,
    });
    expect(receivedScript).toContain('redis.call("INCR", KEYS[1])');
    expect(receivedScript).toContain('redis.call("PEXPIRE", KEYS[1], ARGV[1])');
    expect(receivedNumKeys).toBe(1);
    expect(receivedKey).not.toContain("private-user-id");
    expect(receivedWindow).toBe(1_000);
  });

  it("propagates counter-store failures instead of silently allowing requests", async () => {
    const store: RateLimitCounterStore = {
      async increment() {
        throw new Error("store unavailable");
      },
      async delete() {
        throw new Error("store unavailable");
      },
    };
    const limiter = createRateLimiter({
      namespace: "test",
      windowMs: 1_000,
      maxAttempts: 1,
      store,
    });

    await expect(limiter.hit("user-1")).rejects.toThrow("store unavailable");
  });
});
