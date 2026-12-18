import { describe, expect, it } from "vitest";
import { createRateLimiter, resolveClientIp } from "@/lib/share-rate-limit";
import { createMemoryRateLimitStore } from "@/lib/rate-limit";

describe("share rate limit", () => {
  it("prefers platform-injected client IP headers", () => {
    const request = new Request("http://localhost/api/share/abc/unlock", {
      headers: {
        "x-forwarded-for": "1.2.3.4, 5.6.7.8",
        "x-vercel-forwarded-for": "9.9.9.9",
      },
    });
    expect(resolveClientIp(request)).toBe("9.9.9.9");
  });

  it("uses the rightmost x-forwarded-for hop instead of the spoofable leftmost hop", () => {
    const request = new Request("http://localhost/api/share/abc/unlock", {
      headers: {
        "x-forwarded-for": "203.0.113.1, 198.51.100.2",
      },
    });
    expect(resolveClientIp(request)).toBe("198.51.100.2");
  });

  it("enforces maxAttempts within a window and resets properly", async () => {
    let now = 100;
    const limiter = createRateLimiter({
      namespace: "test",
      windowMs: 1000,
      maxAttempts: 2,
      store: createMemoryRateLimitStore(() => now),
    });
    expect(await limiter.hit("key")).toBe(false);
    expect(await limiter.hit("key")).toBe(false);
    expect(await limiter.hit("key")).toBe(true);

    await limiter.reset("key");
    expect(await limiter.hit("key")).toBe(false);

    expect(await limiter.hit("key2")).toBe(false);
    expect(await limiter.hit("key2")).toBe(false);
    expect(await limiter.hit("key2")).toBe(true);
    now = 1101;
    expect(await limiter.hit("key2")).toBe(false);
  });
});
