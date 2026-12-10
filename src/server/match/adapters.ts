import type { RedisExec } from "./redis-store";

/** Upstash REST client (production on Vercel). */
export async function upstashExec(): Promise<RedisExec> {
  const { Redis } = await import("@upstash/redis");
  const r = new Redis({
    url: process.env.UPSTASH_REDIS_REST_URL!,
    token: process.env.UPSTASH_REDIS_REST_TOKEN!,
    automaticDeserialization: false,
  });
  return {
    eval: (s, k, a) => r.eval(s, k, a),
    hget: (k, f) => r.hget<string>(k, f),
    zscore: (k, m) => r.zscore(k, m),
    zrem: (k, m) => r.zrem(k, m),
    hdel: (k, f) => r.hdel(k, f),
    hset: (k, f, v) => r.hset(k, { [f]: v }),
    lrange: (k, a, b) => r.lrange<string>(k, a, b),
    hgetall: async (k) => (await r.hgetall<Record<string, string>>(k)) ?? {},
    smembers: (k) => r.smembers<string[]>(k),
    get: (k) => r.get<string>(k),
    zcard: (k) => r.zcard(k),
    hlen: (k) => r.hlen(k),
    flushPrefix: async (prefix) => {
      let cursor = "0";
      do {
        const [next, keys] = await r.scan(cursor, { match: `${prefix}*`, count: 500 });
        if (keys.length) await r.del(...keys);
        cursor = String(next);
      } while (cursor !== "0");
    },
  };
}

/** Standard Redis via REDIS_URL (local development and tests). */
export async function nodeRedisExec(url: string): Promise<RedisExec & { quit(): Promise<void> }> {
  const { createClient } = await import("redis");
  const c = createClient({ url });
  await c.connect();
  return {
    eval: (s, keys, args) => c.eval(s, { keys, arguments: args }),
    hget: async (k, f) => (await c.hGet(k, f)) ?? null,
    zscore: async (k, m) => await c.zScore(k, m),
    zrem: (k, m) => c.zRem(k, m),
    hdel: (k, f) => c.hDel(k, f),
    hset: (k, f, v) => c.hSet(k, f, v),
    lrange: (k, a, b) => c.lRange(k, a, b),
    hgetall: (k) => c.hGetAll(k),
    smembers: (k) => c.sMembers(k),
    get: async (k) => (await c.get(k)) ?? null,
    zcard: (k) => c.zCard(k),
    hlen: (k) => c.hLen(k),
    flushPrefix: async (prefix) => {
      for await (const batch of c.scanIterator({ MATCH: `${prefix}*`, COUNT: 500 })) {
        const keys = Array.isArray(batch) ? batch : [batch];
        if (keys.length) await c.del(keys);
      }
    },
    quit: async () => {
      await c.quit();
    },
  };
}
