import { describe, expect, it } from "vitest";
import {
  resolveShareExpiry,
  SHARE_MAX_EXPIRY_MS,
} from "@/lib/share-expiry";

describe("resolveShareExpiry", () => {
  const now = new Date("2026-01-01T00:00:00.000Z");

  it("accepts a future custom expiry up to the maximum", () => {
    const expiresAt = new Date(
      now.getTime() + SHARE_MAX_EXPIRY_MS,
    ).toISOString();
    expect(resolveShareExpiry({ expiresAt }, now)?.toISOString()).toBe(
      expiresAt,
    );
  });

  it("rejects a past custom expiry", () => {
    expect(
      resolveShareExpiry(
        { expiresAt: new Date(now.getTime() - 1000).toISOString() },
        now,
      ),
    ).toBeNull();
  });

  it("rejects a custom expiry beyond the maximum", () => {
    expect(
      resolveShareExpiry(
        {
          expiresAt: new Date(
            now.getTime() + SHARE_MAX_EXPIRY_MS + 1,
          ).toISOString(),
        },
        now,
      ),
    ).toBeNull();
  });

  it("resolves every preset to a future time", () => {
    for (const preset of ["1h", "1d", "7d", "1m"] as const) {
      const resolved = resolveShareExpiry({ preset }, now);
      expect(resolved).toBeInstanceOf(Date);
      expect(resolved!.getTime()).toBeGreaterThan(now.getTime());
    }
  });
});
