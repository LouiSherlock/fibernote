import {
  createRateLimiter,
  resolveClientIpFromHeaders,
} from "@/lib/share-rate-limit";

export const REGISTER_IP_WINDOW_MS = 24 * 60 * 60 * 1000;
export const REGISTER_IP_MAX_ATTEMPTS = 5;

export type RegisterIpDecision =
  | { allowed: true }
  | { allowed: false; reason: "not_allowed" | "rate_limited" };

type HeaderSource = { get: (name: string) => string | null };

export const registerIpLimiter = createRateLimiter({
  namespace: "register-ip",
  windowMs: REGISTER_IP_WINDOW_MS,
  maxAttempts: REGISTER_IP_MAX_ATTEMPTS,
});

/**
 * Parses the optional REGISTER_IP_ALLOWLIST env var. An empty list allows any
 * IP and relies on the per-IP rate limit only.
 */
export function parseRegisterIpAllowlist(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
}

export function getRegisterIpAllowlist(): string[] {
  return parseRegisterIpAllowlist(process.env.REGISTER_IP_ALLOWLIST);
}

/** When true, every registration request is rejected with 401. */
export function isRegistrationDisabled(
  raw: string | undefined = process.env.REGISTER_DISABLED,
): boolean {
  return raw?.trim().toLowerCase() === "true";
}

export async function checkRegisterIp(
  headers: HeaderSource,
  options: {
    allowlist?: string[];
    limiter?: Pick<typeof registerIpLimiter, "hit">;
  } = {},
): Promise<RegisterIpDecision> {
  const ip = resolveClientIpFromHeaders(headers);
  const allowlist = options.allowlist ?? getRegisterIpAllowlist();

  if (allowlist.length > 0 && !allowlist.includes(ip)) {
    return { allowed: false, reason: "not_allowed" };
  }

  const limiter = options.limiter ?? registerIpLimiter;
  if (await limiter.hit(ip)) {
    return { allowed: false, reason: "rate_limited" };
  }

  return { allowed: true };
}
