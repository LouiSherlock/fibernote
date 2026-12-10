import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { bearer } from "better-auth/plugins";
import { nextCookies } from "better-auth/next-js";
import * as authSchema from "@/db/auth-schema";
import { db } from "@/lib/db";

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
});
