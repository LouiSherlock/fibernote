import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { bearer } from "better-auth/plugins";
import { nextCookies } from "better-auth/next-js";
import * as authSchema from "@/db/auth-schema";
import { db } from "@/lib/db";
import {
  getDefaultRateLimitStore,
  RateLimitStoreUnavailableError,
} from "@/lib/rate-limit";
import { checkLoginRateLimit } from "@/lib/login-rate-limit";
import {
  checkRegisterIp,
  isRegistrationDisabled,
} from "@/lib/register-ip-limit";

const baseURL =
  process.env.BETTER_AUTH_URL ??
  (process.env.NODE_ENV === "development" ? "http://localhost:3000" : undefined);
const secret = process.env.BETTER_AUTH_SECRET;

if (!baseURL) {
  throw new Error("Set BETTER_AUTH_URL to the public URL of this application.");
}
if (!secret) {
  throw new Error("Set BETTER_AUTH_SECRET before starting the application.");
}

const configuredProxyMode = process.env.IP_PROXY_MODE?.trim().toLowerCase();
const ipProxyMode: "vercel" | "cloudflare" | "none" =
  configuredProxyMode === "cloudflare"
    ? "cloudflare"
    : configuredProxyMode === "none"
      ? "none"
      : configuredProxyMode === "vercel" || (!configuredProxyMode && process.env.VERCEL)
        ? "vercel"
        : "none";
const trustedProxies = (process.env.TRUSTED_PROXIES ?? "")
  .split(",")
  .map((entry) => entry.trim())
  .filter(Boolean);

function parseRequestEmail(body: unknown): string {
  if (!body || typeof body !== "object" || !("email" in body)) return "";
  const email = (body as { email?: unknown }).email;
  return typeof email === "string" ? email : "";
}

export const auth = betterAuth({
  baseURL,
  secret,
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: authSchema,
  }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
  },
  session: {
    expiresIn: 60 * 60 * 24 * 30,
    updateAge: 60 * 60 * 24,
  },
  rateLimit: {
    // Store HTTP rate limits in Redis so limits hold across serverless instances.
    customStorage: {
      async consume(key, rule) {
        try {
          const result = await getDefaultRateLimitStore().increment(
            `fibernote:rate:auth:${key}`,
            Math.max(1, rule.window) * 1000,
          );
          const allowed = result.count <= rule.max;
          return {
            allowed,
            retryAfter: allowed
              ? null
              : Math.max(1, Math.ceil(result.ttlMs / 1000)),
          };
        } catch (error) {
          // Fail closed on HTTP auth endpoints when the limiter store is down.
          console.error("Auth HTTP rate limit storage error:", error);
          return { allowed: false, retryAfter: 30 };
        }
      },
    },
  },
  advanced: {
    ipAddress: {
      ipAddressHeaders:
        ipProxyMode === "vercel"
          ? ["x-vercel-forwarded-for", "x-forwarded-for"]
          : ipProxyMode === "cloudflare"
            ? ["cf-connecting-ip", "x-forwarded-for"]
            : ["x-forwarded-for"],
      ...(trustedProxies.length > 0 ? { trustedProxies } : {}),
    },
  },
  plugins: [bearer(), nextCookies()],
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path !== "/sign-in/email" && ctx.path !== "/sign-up/email") return;

      const headers = ctx.headers ?? new Headers();
      try {
        if (ctx.path === "/sign-in/email") {
          const allowed = await checkLoginRateLimit(
            headers,
            parseRequestEmail(ctx.body),
          );
          if (!allowed) {
            throw new APIError("TOO_MANY_REQUESTS", {
              code: "LOGIN_RATE_LIMITED",
              message: "Too many login attempts from this network.",
            });
          }
          return;
        }

        if (isRegistrationDisabled()) {
          throw new APIError("UNAUTHORIZED", {
            code: "REGISTER_DISABLED",
            message: "Registration is currently disabled.",
          });
        }

        const decision = await checkRegisterIp(headers);
        if (decision.allowed) return;

        if (decision.reason === "not_allowed") {
          throw new APIError("FORBIDDEN", {
            code: "REGISTER_IP_NOT_ALLOWED",
            message: "Registration is not allowed from this IP address.",
          });
        }

        throw new APIError("TOO_MANY_REQUESTS", {
          code: "REGISTER_IP_RATE_LIMITED",
          message: "Too many registration attempts from this IP address.",
        });
      } catch (error) {
        if (error instanceof RateLimitStoreUnavailableError) {
          throw new APIError("SERVICE_UNAVAILABLE", {
            code: "RATE_LIMIT_UNAVAILABLE",
            message: "Authentication rate limiting is temporarily unavailable.",
          });
        }
        throw error;
      }
    }),
  },
});
