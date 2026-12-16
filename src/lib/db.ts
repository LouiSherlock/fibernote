import { Pool } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import * as authSchema from "@/db/auth-schema";
import {
  aiConversations,
  aiMessages,
  folders,
  noteMembers,
  notes,
  tags,
} from "@/db/schema";

const databaseUrl =
  process.env.DATABASE_URL_POOLED ?? process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error("Set DATABASE_URL_POOLED or DATABASE_URL to connect to Neon.");
}

const pool = new Pool({
  connectionString: databaseUrl,
  max: 1,
  allowExitOnIdle: true,
});

export const db = drizzle(pool, {
  schema: {
    ...authSchema,
    aiConversations,
    aiMessages,
    folders,
    noteMembers,
    notes,
    tags,
  },
});
