import { describe, expect, it } from "vitest";
import {
  createRateLimiter,
  resolveClientIp,
  resolveClientIpFromHeaders,
} from "@/lib/share-rate-limit";
import { createMemoryRateLimitStore } from "@/lib/rate-limit";

describe("share rate limit", () => {
  it("prefers Vercel IP headers only in Vercel mode and ignores spoofed Cloudflare headers", () => {
    const headers = new Headers({
      "x-forwarded-for": "1.2.3.4, 5.6.7.8",
      "x-vercel-forwarded-for": "9.9.9.9",
      "cf-connecting-ip": "6.6.6.6",
    });
    expect(resolveClientIpFromHeaders(headers, { proxyMode: "vercel" })).toBe("9.9.9.9");
  });

  it("does not trust platform headers from other platforms in default proxy mode", () => {
    const headers = new Headers({
      "x-forwarded-for": "203.0.113.1",
      "x-vercel-forwarded-for": "9.9.9.9",
      "cf-connecting-ip": "6.6.6.6",
      "fly-client-ip": "7.7.7.7",
    });
    expect(resolveClientIpFromHeaders(headers, { proxyMode: "none" })).toBe("203.0.113.1");
  });

  it("rejects non-IP values instead of using arbitrary strings as limit keys", () => {
    const headers = new Headers({
      "x-vercel-forwarded-for": "not-an-ip",
      "x-forwarded-for": "spoofed-garbage",
      "x-real-ip": "198.51.100.7",
    });
    expect(resolveClientIpFromHeaders(headers, { proxyMode: "vercel" })).toBe("198.51.100.7");
  });

  it("uses Cloudflare IP only in Cloudflare mode", () => {
    const headers = new Headers({ "cf-connecting-ip": "203.0.113.50" });
    expect(resolveClientIpFromHeaders(headers, { proxyMode: "cloudflare" })).toBe("203.0.113.50");
    expect(resolveClientIpFromHeaders(headers, { proxyMode: "none" })).not.toBe("203.0.113.50");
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
