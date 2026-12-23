import { describe, expect, it } from "vitest";
import { createLoginRateLimiters, checkLoginRateLimit } from "@/lib/login-rate-limit";
import { createMemoryRateLimitStore } from "@/lib/rate-limit";

function headersWith(entries: Record<string, string>) {
  return new Headers(entries);
}

describe("login rate limit", () => {
  it("blocks brute force on one (IP, email) pair without locking other IPs for that account", async () => {
    const limiters = createLoginRateLimiters(createMemoryRateLimitStore());
    const attackerHeaders = headersWith({ "x-forwarded-for": "203.0.113.10" });

    for (let i = 0; i < 10; i++) {
      expect(
        await checkLoginRateLimit(attackerHeaders, "Victim@Example.com", {
          limiters,
          proxyMode: "none",
        }),
      ).toBe(true);
    }

    expect(
      await checkLoginRateLimit(attackerHeaders, "victim@example.com", {
        limiters,
        proxyMode: "none",
      }),
    ).toBe(false);

    // A different IP (the legitimate owner) can still attempt that email.
    expect(
      await checkLoginRateLimit(
        headersWith({ "x-forwarded-for": "198.51.100.20" }),
        "victim@example.com",
        { limiters, proxyMode: "none" },
      ),
    ).toBe(true);
  });

  it("caps credential stuffing across many emails from a single IP", async () => {
    const limiters = createLoginRateLimiters(createMemoryRateLimitStore());
    const headers = headersWith({ "x-forwarded-for": "203.0.113.99" });

    for (let i = 0; i < 60; i++) {
      expect(
        await checkLoginRateLimit(headers, `user${i}@example.com`, {
          limiters,
          proxyMode: "none",
        }),
      ).toBe(true);
    }
    expect(
      await checkLoginRateLimit(headers, "one-more@example.com", {
        limiters,
        proxyMode: "none",
      }),
    ).toBe(false);
  });
});
