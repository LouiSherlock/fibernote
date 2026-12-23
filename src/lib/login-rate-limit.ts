import {
  createRateLimiter,
  type RateLimitCounterStore,
} from "@/lib/rate-limit";
import {
  resolveClientIpFromHeaders,
  type IpProxyMode,
} from "@/lib/share-rate-limit";

const LOGIN_WINDOW_MS = 10 * 60 * 1000;
// Per-IP ceiling absorbs shared NAT traffic while blocking bulk credential stuffing.
const LOGIN_IP_MAX_ATTEMPTS = 60;
// Per-(IP, email) ceiling blocks targeted brute force without letting an
// attacker lock the real account holder out from a different network.
const LOGIN_IP_EMAIL_MAX_ATTEMPTS = 10;

type HeaderSource = { get: (name: string) => string | null };

export function createLoginRateLimiters(store?: RateLimitCounterStore) {
  return {
    ipLimiter: createRateLimiter({
      namespace: "login-ip",
      windowMs: LOGIN_WINDOW_MS,
      maxAttempts: LOGIN_IP_MAX_ATTEMPTS,
      store,
    }),
    ipEmailLimiter: createRateLimiter({
      namespace: "login-ip-email",
      windowMs: LOGIN_WINDOW_MS,
      maxAttempts: LOGIN_IP_EMAIL_MAX_ATTEMPTS,
      store,
    }),
  };
}

const defaultLimiters = createLoginRateLimiters();

export async function checkLoginRateLimit(
  headers: HeaderSource,
  email: string,
  options: {
    limiters?: ReturnType<typeof createLoginRateLimiters>;
    proxyMode?: IpProxyMode;
  } = {},
): Promise<boolean> {
  const limiters = options.limiters ?? defaultLimiters;
  const ip = resolveClientIpFromHeaders(headers, { proxyMode: options.proxyMode });
  const normalizedEmail = email.trim().toLowerCase();

  // Do not short-circuit so both counters stay consistent.
  const [ipLimited, pairLimited] = await Promise.all([
    limiters.ipLimiter.hit(ip),
    limiters.ipEmailLimiter.hit(`${ip}:${normalizedEmail}`),
  ]);
  return !(ipLimited || pairLimited);
}
