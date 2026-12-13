import { beforeEach, describe, expect, it } from "vitest";
import {
  checkAiRateLimit,
  resetAiRateLimit,
} from "@/lib/ai/rate-limit";

describe("checkAiRateLimit", () => {
  beforeEach(() => {
    resetAiRateLimit();
  });

  it("allows the configured number of requests per window", () => {
    for (let index = 0; index < 40; index += 1) {
      expect(checkAiRateLimit("user-1").limited).toBe(false);
    }

    const blocked = checkAiRateLimit("user-1");
    expect(blocked.limited).toBe(true);
    expect(blocked.retryAfter).toBeGreaterThan(0);
  });

  it("tracks users independently", () => {
    for (let index = 0; index < 40; index += 1) {
      checkAiRateLimit("user-1");
    }

    expect(checkAiRateLimit("user-1").limited).toBe(true);
    expect(checkAiRateLimit("user-2").limited).toBe(false);
  });
});
