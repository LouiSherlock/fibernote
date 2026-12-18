import { Redis } from "@upstash/redis";

let client: Redis | null = null;

export function getRedis() {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token) return null;

  client ??= new Redis({ url, token });
  return client;
}
