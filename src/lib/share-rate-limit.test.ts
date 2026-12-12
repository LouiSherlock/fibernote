import { describe, expect, it } from "vitest";
import { createRateLimiter, resolveClientIp } from "@/lib/share-rate-limit";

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

  it("enforces maxAttempts within window and resets properly", () => {
    const limiter = createRateLimiter({ windowMs: 1000, maxAttempts: 2 });
    expect(limiter.hit("key", 100)).toBe(false);
    expect(limiter.hit("key", 200)).toBe(false);
    expect(limiter.hit("key", 300)).toBe(true);

    limiter.reset("key");
    expect(limiter.hit("key", 400)).toBe(false);

    expect(limiter.hit("key2", 100)).toBe(false);
    expect(limiter.hit("key2", 200)).toBe(false);
    expect(limiter.hit("key2", 300)).toBe(true);
    expect(limiter.hit("key2", 1101)).toBe(false);
  });
});
