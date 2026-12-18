import { describe, expect, it } from "vitest";
import { createMemoryRateLimitStore } from "@/lib/rate-limit";
import { createAiRateLimiter } from "@/lib/ai/rate-limit";

describe("checkAiRateLimit", () => {
  it("allows the configured number of requests per window", async () => {
    const limiter = createAiRateLimiter(createMemoryRateLimitStore());
    for (let index = 0; index < 40; index += 1) {
      expect((await limiter.check("user-1")).limited).toBe(false);
    }

    const blocked = await limiter.check("user-1");
    expect(blocked.limited).toBe(true);
    expect(blocked.retryAfter).toBeGreaterThan(0);
  });

  it("tracks users independently", async () => {
    const limiter = createAiRateLimiter(createMemoryRateLimitStore());
    for (let index = 0; index < 40; index += 1) {
      await limiter.check("user-1");
    }

    expect((await limiter.check("user-1")).limited).toBe(true);
    expect((await limiter.check("user-2")).limited).toBe(false);
  });
});
