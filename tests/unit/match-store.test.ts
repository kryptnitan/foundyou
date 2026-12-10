import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { nodeRedisExec } from "@/server/match/adapters";
import { MemoryStore } from "@/server/match/memory-store";
import { RedisStore } from "@/server/match/redis-store";
import type { MatchStore, Ticket } from "@/server/match/types";

/**
 * Contract tests: the same matching rules must hold for the in-memory store
 * (demo mode) and the Redis/Lua store (production). Redis cases run when
 * REDIS_URL is set, e.g. `REDIS_URL=redis://localhost:6379 pnpm test`.
 */

const T0 = 1_000_000;
const ticket = (userId: string, over: Partial<Ticket> = {}): Ticket => ({
  userId, mode: "friends", interests: [], languages: [], gender: "unspecified", seeking: [],
  age: 25, ageMin: 18, ageMax: 99, joinedAt: T0, ...over,
});

let redisQuit: (() => Promise<void>) | undefined;
const stores: Array<[string, () => Promise<MatchStore>]> = [["memory", async () => new MemoryStore()]];
if (process.env.REDIS_URL) {
  let shared: RedisStore | undefined;
  stores.push([
    "redis",
    async () => {
      if (!shared) {
        const exec = await nodeRedisExec(process.env.REDIS_URL!);
        redisQuit = exec.quit;
        shared = new RedisStore(exec, `fytest:${randomUUID().slice(0, 8)}:`);
      }
      return shared;
    },
  ]);
}
afterAll(async () => redisQuit?.());

describe.each(stores)("%s store", (_name, make) => {
  let s: MatchStore;
  beforeAll(async () => {
    s = await make();
  });
  beforeEach(async () => s.reset());

  const join = async (t: Ticket, now = T0) => s.enqueue(t, now);
  const match = (u: string, now = T0, mode: Ticket["mode"] = "friends") => s.tryMatch(u, mode, randomUUID(), now);

  it("pairs two people with something in common", async () => {
    await join(ticket("ana", { interests: ["music"] }));
    expect(await match("ana")).toBeNull(); // alone in the queue
    await join(ticket("ben", { interests: ["music", "tech"] }));
    const rec = await match("ben");
    expect(rec).toMatchObject({ a: "ana", b: "ben", mode: "friends" });
    expect((await s.getActive("ana"))?.id).toBe(rec!.id);
    expect(await s.isQueued("ana", "friends")).toBe(false);
    // asking again returns the same session instead of a new one
    expect((await match("ben"))?.id).toBe(rec!.id);
  });

  it("never matches across modes", async () => {
    await join(ticket("ana", { mode: "talk" }));
    await join(ticket("ben", { mode: "friends" }));
    expect(await match("ben", T0 + 60_000)).toBeNull();
  });

  it("waits for common ground, then relaxes after 10s", async () => {
    await join(ticket("ana", { interests: ["anime"], languages: ["ja"] }));
    await join(ticket("ben", { interests: ["football"], languages: ["en"] }));
    expect(await match("ben", T0 + 5_000)).toBeNull();
    expect(await s.touch("ana", T0 + 9_000)).toBeUndefined();
    expect(await match("ben", T0 + 10_000)).toMatchObject({ a: "ana", b: "ben" });
  });

  it("people with an empty profile can match straight away", async () => {
    await join(ticket("ana", { interests: ["anime"] }));
    await join(ticket("ben"));
    expect(await match("ben")).not.toBeNull();
  });

  it("prefers a shared language over a shared hobby", async () => {
    await join(ticket("hobby", { interests: ["music"] }));
    await join(ticket("lang", { languages: ["yo"] }));
    await join(ticket("me", { interests: ["music"], languages: ["yo"] }));
    expect((await match("me"))?.a).toBe("lang");
  });

  it("keeps your place in line when you re-join", async () => {
    await join(ticket("old"), T0);
    await join(ticket("new"), T0 + 1_000);
    await join(ticket("old"), T0 + 2_000); // heartbeat-style re-enqueue
    await join(ticket("me"), T0 + 3_000);
    expect((await match("me", T0 + 3_000))?.a).toBe("old");
  });

  it("dating respects both people's gender preferences, even after relaxing", async () => {
    const d = { mode: "dating" as const };
    await join(ticket("w_seeks_m", { ...d, gender: "woman", seeking: ["man"] }));
    await join(ticket("w_seeks_w", { ...d, gender: "woman", seeking: ["woman"] }));
    await s.touch("w_seeks_m", T0 + 20_000);
    expect(await match("w_seeks_w", T0 + 20_000, "dating")).toBeNull(); // relaxed, still incompatible
    await join(ticket("m_seeks_w", { ...d, gender: "man", seeking: ["woman"] }), T0 + 20_000);
    expect((await match("m_seeks_w", T0 + 20_000, "dating"))?.a).toBe("w_seeks_m");
  });

  it("dating respects both people's age ranges", async () => {
    const d = { mode: "dating" as const };
    await join(ticket("young", { ...d, age: 20, ageMin: 18, ageMax: 25 }));
    await join(ticket("older", { ...d, age: 40, ageMin: 18, ageMax: 99 }));
    await s.touch("young", T0 + 20_000);
    expect(await match("older", T0 + 20_000, "dating")).toBeNull(); // 40 is outside young's 18–25
    await join(ticket("peer", { ...d, age: 23, ageMin: 20, ageMax: 30 }), T0 + 20_000);
    expect((await match("peer", T0 + 20_000, "dating"))?.a).toBe("young");
  });

  it("drops people who stopped sending heartbeats", async () => {
    await join(ticket("ghost"), T0);
    await join(ticket("me"), T0 + 31_000);
    expect(await match("me", T0 + 31_000)).toBeNull();
    expect(await s.isQueued("ghost", "friends")).toBe(false);
  });

  it("ending a chat deletes its messages and blocks an instant re-match", async () => {
    await join(ticket("ana"));
    await join(ticket("ben"));
    const rec = (await match("ben"))!;
    const msg = { id: "m1", senderId: "ana", kind: "text" as const, body: "hi", at: T0 };
    expect(await s.appendMessage(rec.id, msg)).toBe(true);
    expect(await s.getMessages(rec.id)).toHaveLength(1);

    expect(await s.endSession(rec.id, "stranger", T0)).toBeNull(); // not a participant
    expect((await s.endSession(rec.id, "ana", T0))?.id).toBe(rec.id);
    expect(await s.getMessages(rec.id)).toHaveLength(0);
    expect(await s.appendMessage(rec.id, { ...msg, id: "m2" })).toBe(false);
    expect(await s.getActive("ben")).toBeNull();

    await join(ticket("ana"), T0 + 1_000);
    await join(ticket("ben"), T0 + 1_000);
    expect(await match("ben", T0 + 1_000)).toBeNull(); // just skipped each other
    await join(ticket("ana"), T0 + 10 * 60_000 + 1);
    await join(ticket("ben"), T0 + 10 * 60_000 + 1);
    expect(await match("ben", T0 + 10 * 60_000 + 1)).not.toBeNull();
  });

  it("stores reactions per user", async () => {
    await join(ticket("ana"));
    await join(ticket("ben"));
    const rec = (await match("ben"))!;
    await s.appendMessage(rec.id, { id: "m1", senderId: "ana", kind: "text", body: "hi", at: T0 });
    await s.react(rec.id, "m1", "ben", "😂");
    await s.react(rec.id, "m1", "ana", "🔥");
    await s.react(rec.id, "m1", "ana", null);
    expect((await s.getMessages(rec.id))[0].reactions).toEqual({ ben: "😂" });
  });

  it("never puts anyone in two chats, even with simultaneous searches", async () => {
    const users = Array.from({ length: 12 }, (_, i) => `u${i}`);
    for (const u of users) await join(ticket(u));
    const results = await Promise.all(users.map((u) => match(u)));
    const sessions = new Map<string, Set<string>>();
    for (const r of results) if (r) sessions.set(r.id, new Set([r.a, r.b]));
    const everyone = [...sessions.values()].flatMap((x) => [...x]);
    expect(new Set(everyone).size).toBe(everyone.length); // nobody appears twice
    expect(sessions.size).toBe(6);
    for (const u of users) expect(await s.getActive(u)).not.toBeNull();
  });

  // ── Keep ────────────────────────────────────────────────────────────
  const pair = async () => {
    await join(ticket("ana"));
    await join(ticket("ben"));
    const rec = (await match("ben"))!;
    await s.appendMessage(rec.id, { id: "m1", senderId: "ana", kind: "text", body: "hi", at: T0 });
    return rec;
  };

  it("one Keep is not mutual; the second one is", async () => {
    const rec = await pair();
    const first = await s.keep(rec.id, "ana");
    expect(first).toMatchObject({ mutual: false, ended: false, keepers: ["ana"] });
    expect(await s.keep(rec.id, "ana")).toMatchObject({ mutual: false }); // tapping twice changes nothing
    const second = await s.keep(rec.id, "ben");
    expect(second?.mutual).toBe(true);
    expect((await s.getKeepers(rec.id)).sort()).toEqual(["ana", "ben"]);
  });

  it("strangers can't keep someone else's chat", async () => {
    const rec = await pair();
    expect(await s.keep(rec.id, "eve")).toBeNull();
  });

  it("without any Keep, ending deletes everything and Keep is no longer possible", async () => {
    const rec = await pair();
    expect((await s.endSession(rec.id, "ana", T0))?.retained).toBe(false);
    expect(await s.getMessages(rec.id)).toHaveLength(0);
    expect(await s.keep(rec.id, "ben")).toBeNull();
  });

  it("if one person kept it, the ended chat is held so the other can still Keep", async () => {
    const rec = await pair();
    await s.keep(rec.id, "ana");
    expect((await s.endSession(rec.id, "ben", T0))?.retained).toBe(true);
    expect(await s.getActive("ana")).toBeNull();
    expect(await s.getMessages(rec.id)).toHaveLength(1); // held, not deleted
    expect(await s.appendMessage(rec.id, { id: "m2", senderId: "ana", kind: "text", body: "x", at: T0 })).toBe(false);
    const late = await s.keep(rec.id, "ben");
    expect(late).toMatchObject({ mutual: true, ended: true });
  });

  it("finalizing a kept chat clears it from Redis and the pair is never random-matched again", async () => {
    const rec = await pair();
    await s.keep(rec.id, "ana");
    await s.keep(rec.id, "ben");
    expect((await s.finalizeKept(rec.id))?.id).toBe(rec.id);
    expect(await s.getActive("ana")).toBeNull();
    expect(await s.getMessages(rec.id)).toHaveLength(0);
    expect(await s.getKeepers(rec.id)).toHaveLength(0);
    const later = T0 + 24 * 3600_000;
    await join(ticket("ana", { joinedAt: later }), later);
    await join(ticket("ben", { joinedAt: later }), later);
    expect(await match("ben", later)).toBeNull();
    await s.unavoid("ana", "ben"); // e.g. after they remove each other as connections
    expect(await match("ben", later)).not.toBeNull();
  });

  it("live stats count online people, queues and active chats", async () => {
    await join(ticket("ana"));
    await join(ticket("ben"));
    await join(ticket("cat", { mode: "dating" }));
    await match("ben");
    await s.touch("ghost", T0 - 120_000); // gone
    expect(await s.liveStats(T0, 60_000)).toEqual({ online: 3, queued: { friends: 0, dating: 1, talk: 0 }, activeChats: 1 });
  });
});
