import { defineConfig } from "drizzle-kit";

const databaseUrl =
  process.env.DATABASE_URL ?? process.env.DATABASE_URL_POOLED;

if (!databaseUrl) {
  throw new Error("Set DATABASE_URL or DATABASE_URL_POOLED before running Drizzle.");
}

export default defineConfig({
  schema: ["./src/db/auth-schema.ts", "./src/db/schema.ts"],
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: { url: databaseUrl },
});
