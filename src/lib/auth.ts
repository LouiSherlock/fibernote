import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { bearer } from "better-auth/plugins";
import { nextCookies } from "better-auth/next-js";
import * as authSchema from "@/db/auth-schema";
import { db } from "@/lib/db";
import { RateLimitStoreUnavailableError } from "@/lib/rate-limit";
import { checkRegisterIp } from "@/lib/register-ip-limit";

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
  plugins: [bearer(), nextCookies()],
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path !== "/sign-up/email") return;

      let decision: Awaited<ReturnType<typeof checkRegisterIp>>;
      try {
        decision = await checkRegisterIp(ctx.headers ?? new Headers());
      } catch (error) {
        if (!(error instanceof RateLimitStoreUnavailableError)) throw error;
        throw new APIError("SERVICE_UNAVAILABLE", {
          code: "RATE_LIMIT_UNAVAILABLE",
          message: "Registration is temporarily unavailable.",
        });
      }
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
    }),
  },
});
