import "server-only";
import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import { headers } from "next/headers";

type Window = `${number} ${"s" | "m" | "h"}`;

const hasUpstash = !!(process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN);
const redis = hasUpstash ? Redis.fromEnv() : null;
const limiters = new Map<string, Ratelimit>();

// In-memory fallback for local dev / demo (per server instance only).
const memory = new Map<string, { count: number; resetAt: number }>();
function windowMs(w: Window) {
  const [n, unit] = w.split(" ");
  return Number(n) * (unit === "s" ? 1000 : unit === "m" ? 60_000 : 3_600_000);
}

/** Sliding-window rate limit. Returns true if the action is allowed. */
export async function rateLimit(name: string, key: string, limit: number, window: Window): Promise<boolean> {
  if (redis) {
    const id = `${name}:${limit}:${window}`;
    let rl = limiters.get(id);
    if (!rl) {
      rl = new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(limit, window), prefix: `fy:rl:${name}` });
      limiters.set(id, rl);
    }
    return (await rl.limit(key)).success;
  }
  const k = `${name}:${key}`;
  const now = Date.now();
  const cur = memory.get(k);
  if (!cur || cur.resetAt < now) {
    memory.set(k, { count: 1, resetAt: now + windowMs(window) });
    return true;
  }
  cur.count += 1;
  return cur.count <= limit;
}

export async function clientIp() {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
}
