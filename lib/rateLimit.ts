import { Redis } from "@upstash/redis";

const LIMITS = [
  { name: "minute", seconds: 60, max: 10 },
  { name: "day", seconds: 86400, max: 100 },
];

export async function isRateLimited(ip: string): Promise<boolean> {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return false;

  const redis = new Redis({ url, token });

  try {
    for (const { name, seconds, max } of LIMITS) {
      const slot = Math.floor(Date.now() / 1000 / seconds);
      const key = `rate:chat:${name}:${ip}:${slot}`;
      const count = await redis.incr(key);
      if (count === 1) await redis.expire(key, seconds);
      if (count > max) return true;
    }
  } catch (err) {
    console.error("Rate limit check failed:", err);
  }

  return false;
}
