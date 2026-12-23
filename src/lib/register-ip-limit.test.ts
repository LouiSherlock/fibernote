import { describe, expect, it } from "vitest";
import {
  checkRegisterIp,
  isRegistrationDisabled,
  parseRegisterIpAllowlist,
} from "@/lib/register-ip-limit";
import { createRateLimiter } from "@/lib/share-rate-limit";
import { createMemoryRateLimitStore } from "@/lib/rate-limit";

function headersWith(entries: Record<string, string>) {
  return new Headers(entries);
}

describe("register IP limit", () => {
  it("parses comma-separated allowlist entries", () => {
    expect(parseRegisterIpAllowlist(" 127.0.0.1, 203.0.113.10 ,, ")).toEqual([
      "127.0.0.1",
      "203.0.113.10",
    ]);
    expect(parseRegisterIpAllowlist(undefined)).toEqual([]);
  });

  it("treats only true (case-insensitive, trimmed) as registration disabled", () => {
    expect(isRegistrationDisabled("true")).toBe(true);
    expect(isRegistrationDisabled(" TRUE ")).toBe(true);
    expect(isRegistrationDisabled("false")).toBe(false);
    expect(isRegistrationDisabled("1")).toBe(false);
    expect(isRegistrationDisabled("")).toBe(false);
    expect(isRegistrationDisabled(undefined)).toBe(false);
  });

  it("rejects IPs outside a configured allowlist", async () => {
    const limiter = createRateLimiter({
      namespace: "test",
      windowMs: 1000,
      maxAttempts: 5,
      store: createMemoryRateLimitStore(),
    });
    expect(
      await checkRegisterIp(headersWith({ "x-forwarded-for": "203.0.113.10" }), {
        allowlist: ["127.0.0.1"],
        limiter,
      }),
    ).toEqual({ allowed: false, reason: "not_allowed" });

    expect(
      await checkRegisterIp(headersWith({ "x-forwarded-for": "127.0.0.1" }), {
        allowlist: ["127.0.0.1"],
        limiter,
      }),
    ).toEqual({ allowed: true });
  });

  it("rate limits registration attempts per IP", async () => {
    const limiter = createRateLimiter({
      namespace: "test",
      windowMs: 1000,
      maxAttempts: 2,
      store: createMemoryRateLimitStore(),
    });
    const headers = headersWith({ "x-forwarded-for": "203.0.113.10" });

    expect(await checkRegisterIp(headers, { allowlist: [], limiter })).toEqual({
      allowed: true,
    });
    expect(await checkRegisterIp(headers, { allowlist: [], limiter })).toEqual({
      allowed: true,
    });
    expect(await checkRegisterIp(headers, { allowlist: [], limiter })).toEqual({
      allowed: false,
      reason: "rate_limited",
    });

    expect(
      await checkRegisterIp(
        headersWith({ "x-forwarded-for": "203.0.113.11" }),
        { allowlist: [], limiter },
      ),
    ).toEqual({ allowed: true });
  });
});
