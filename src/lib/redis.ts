import Redis from "ioredis";

let client: Redis | null = null;

export function getRedis() {
  const url = process.env.UPSTASH_REDIS_URL?.trim();
  if (!url) return null;

  if (!client) {
    client = new Redis(url, {
      connectTimeout: 5_000,
      maxRetriesPerRequest: 1,
    });
    client.on("error", (error) => {
      console.error("Redis connection error:", error);
    });
  }
  return client;
}
