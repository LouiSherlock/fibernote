import { describe, expect, it } from "vitest";
import {
  checkRegisterIp,
  parseRegisterIpAllowlist,
} from "@/lib/register-ip-limit";
import { createRateLimiter } from "@/lib/share-rate-limit";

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

  it("rejects IPs outside a configured allowlist", () => {
    const limiter = createRateLimiter({ windowMs: 1000, maxAttempts: 5 });
    expect(
      checkRegisterIp(headersWith({ "x-forwarded-for": "203.0.113.10" }), {
        allowlist: ["127.0.0.1"],
        limiter,
      }),
    ).toEqual({ allowed: false, reason: "not_allowed" });

    expect(
      checkRegisterIp(headersWith({ "x-forwarded-for": "127.0.0.1" }), {
        allowlist: ["127.0.0.1"],
        limiter,
      }),
    ).toEqual({ allowed: true });
  });

  it("rate limits registration attempts per IP", () => {
    const limiter = createRateLimiter({ windowMs: 1000, maxAttempts: 2 });
    const headers = headersWith({ "x-forwarded-for": "203.0.113.10" });

    expect(checkRegisterIp(headers, { allowlist: [], limiter })).toEqual({
      allowed: true,
    });
    expect(checkRegisterIp(headers, { allowlist: [], limiter })).toEqual({
      allowed: true,
    });
    expect(checkRegisterIp(headers, { allowlist: [], limiter })).toEqual({
      allowed: false,
      reason: "rate_limited",
    });

    expect(
      checkRegisterIp(
        headersWith({ "x-forwarded-for": "203.0.113.11" }),
        { allowlist: [], limiter },
      ),
    ).toEqual({ allowed: true });
  });
});
