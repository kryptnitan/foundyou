import "server-only";
import { upstashExec, nodeRedisExec } from "./adapters";
import { MemoryStore } from "./memory-store";
import { RedisStore } from "./redis-store";
import type { MatchStore } from "./types";

declare global {
  var __fyMatchStore: Promise<MatchStore> | undefined;
}

/**
 * Upstash in production, REDIS_URL for local Redis, otherwise an in-process
 * store (demo mode / single dev server only — it can't pair users across
 * serverless instances, so production refuses to use it).
 */
export function matchStore(): Promise<MatchStore> {
  if (!globalThis.__fyMatchStore) {
    globalThis.__fyMatchStore = (async () => {
      if (process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN) {
        return new RedisStore(await upstashExec());
      }
      if (process.env.REDIS_URL) return new RedisStore(await nodeRedisExec(process.env.REDIS_URL));
      if (process.env.NODE_ENV === "production" && process.env.FOUNDYOU_ALLOW_DEMO !== "1") {
        throw new Error("Matching needs Redis: set UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN.");
      }
      return new MemoryStore();
    })();
  }
  return globalThis.__fyMatchStore;
}

export * from "./types";
