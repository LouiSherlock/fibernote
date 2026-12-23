import { Pool } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import * as authSchema from "@/db/auth-schema";
import {
  aiConversations,
  aiMessages,
  folders,
  notes,
  tags,
} from "@/db/schema";

const databaseUrl =
  process.env.DATABASE_URL_POOLED ?? process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error("Set DATABASE_URL_POOLED or DATABASE_URL to connect to Neon.");
}

function parsePoolMax(raw: string | undefined): number {
  if (raw === undefined || raw === "") return 5;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1) {
    throw new Error(`DB_POOL_MAX must be a positive integer, got "${raw}".`);
  }
  return value;
}

// Pool connects over WebSockets, which need a global WebSocket (Node >= 22.4) or
// `neonConfig.webSocketConstructor` set to a custom implementation (e.g. `ws`).
// Warn instead of throwing at import time so non-DB tests can still load this module.
if (typeof WebSocket === "undefined") {
  console.warn(
    "Global WebSocket is unavailable: Neon Pool connections require Node.js >= 22.4 " +
      "or `neonConfig.webSocketConstructor` configured with a WebSocket implementation (e.g. `ws`).",
  );
}

const pool = new Pool({
  connectionString: databaseUrl,
  max: parsePoolMax(process.env.DB_POOL_MAX),
  connectionTimeoutMillis: 5_000,
  idleTimeoutMillis: 60_000,
  allowExitOnIdle: true,
  // Sent as a PG startup parameter (milliseconds), cancels slow statements server-side.
  statement_timeout: 20_000,
  // Client-side backstop above statement_timeout so server cancellation lands first
  // and returns a clean connection to the pool instead of an in-flight one.
  query_timeout: 25_000,
});

export const db = drizzle(pool, {
  schema: {
    ...authSchema,
    aiConversations,
    aiMessages,
    folders,
    notes,
    tags,
  },
});
