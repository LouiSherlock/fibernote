import {
  createRateLimiter,
  type RateLimitCounterStore,
} from "@/lib/rate-limit";

const WINDOW_MS = 10 * 60 * 1000;
const MAX_REQUESTS = 40;

export function createAiRateLimiter(store?: RateLimitCounterStore) {
  return createRateLimiter({
    namespace: "ai-user",
    windowMs: WINDOW_MS,
    maxAttempts: MAX_REQUESTS,
    store,
  });
}

const aiRateLimiter = createAiRateLimiter();

export function checkAiRateLimit(userId: string) {
  return aiRateLimiter.check(userId);
}
