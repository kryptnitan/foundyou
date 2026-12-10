import type { Mode } from "@/lib/constants";
import { APPEND_MESSAGE, END_SESSION, ENQUEUE, FINALIZE_KEPT, KEEP, REACT, TRY_MATCH } from "./lua";
import {
  CHAT_MAX_MESSAGES, CHAT_TTL_SECONDS, DEFAULT_TUNING, type ChatMsg, type EndResult, type KeepResult, type MatchStore,
  type MatchTuning, type SessionRec, type Ticket,
} from "./types";

/** Minimal Redis surface, satisfied by Upstash (prod) and node-redis (local dev/tests). */
export interface RedisExec {
  eval(script: string, keys: string[], args: string[]): Promise<unknown>;
  hget(key: string, field: string): Promise<string | null>;
  zscore(key: string, member: string): Promise<number | null>;
  zrem(key: string, member: string): Promise<unknown>;
  hdel(key: string, field: string): Promise<unknown>;
  hset(key: string, field: string, value: string): Promise<unknown>;
  lrange(key: string, start: number, stop: number): Promise<string[]>;
  hgetall(key: string): Promise<Record<string, string>>;
  smembers(key: string): Promise<string[]>;
  get(key: string): Promise<string | null>;
  zcard(key: string): Promise<number>;
  hlen(key: string): Promise<number>;
  flushPrefix(prefix: string): Promise<void>;
}

const MODES: Mode[] = ["friends", "dating", "talk"];

export class RedisStore implements MatchStore {
  readonly kind = "redis" as const;
  constructor(private r: RedisExec, private prefix = "fy:") {}

  private k = {
    q: (m: Mode) => `${this.prefix}q:${m}`,
    tickets: () => `${this.prefix}tickets`,
    seen: () => `${this.prefix}seen`,
    avoid: () => `${this.prefix}avoid`,
    sessions: () => `${this.prefix}sessions`,
    active: () => `${this.prefix}active`,
    msgs: (s: string) => `${this.prefix}m:${s}`,
    reacts: (s: string) => `${this.prefix}r:${s}`,
    keepers: (s: string) => `${this.prefix}k:${s}`,
    retained: (s: string) => `${this.prefix}ret:${s}`,
  };
  private sessionKeys(s: string) {
    return [this.k.sessions(), this.k.active(), this.k.avoid(), this.k.msgs(s), this.k.reacts(s), this.k.keepers(s), this.k.retained(s)];
  }

  async enqueue(t: Ticket, now: number) {
    const { joinedAt: _ignored, ...ticket } = t;
    void _ignored; // join time lives in the queue's sorted-set score
    await this.r.eval(
      ENQUEUE,
      [...MODES.map(this.k.q), this.k.tickets(), this.k.seen()],
      [t.userId, t.mode, JSON.stringify(ticket), String(now)],
    );
  }

  async tryMatch(userId: string, mode: Mode, sessionId: string, now: number, tuning: MatchTuning = DEFAULT_TUNING) {
    const res = await this.r.eval(
      TRY_MATCH,
      [this.k.q(mode), this.k.tickets(), this.k.seen(), this.k.avoid(), this.k.sessions(), this.k.active()],
      [userId, sessionId, String(now), String(tuning.relaxAfterMs), String(tuning.staleMs), mode],
    );
    return parseRec(res);
  }

  async cancel(userId: string, mode: Mode) {
    await this.r.zrem(this.k.q(mode), userId);
    await this.r.hdel(this.k.tickets(), userId);
  }

  async isQueued(userId: string, mode: Mode) {
    return (await this.r.zscore(this.k.q(mode), userId)) !== null;
  }

  async getActive(userId: string) {
    const sid = await this.r.hget(this.k.active(), userId);
    if (!sid) return null;
    return parseRec(await this.r.hget(this.k.sessions(), sid));
  }

  async touch(userId: string, now: number) {
    await this.r.hset(this.k.seen(), userId, String(now));
  }

  async lastSeen(userId: string) {
    const v = await this.r.hget(this.k.seen(), userId);
    return v === null ? null : Number(v);
  }

  async endSession(sessionId: string, userId: string, now: number, tuning: MatchTuning = DEFAULT_TUNING): Promise<EndResult | null> {
    const res = (await this.r.eval(END_SESSION, this.sessionKeys(sessionId), [
      sessionId, userId, String(now), String(tuning.avoidMs), String(Math.ceil(tuning.keepWindowMs / 1000)),
    ])) as [string, string] | null;
    if (!res) return null;
    return { ...parseRec(res[0])!, retained: String(res[1]) === "1" };
  }

  async keep(sessionId: string, userId: string): Promise<KeepResult | null> {
    const res = (await this.r.eval(KEEP, [this.k.sessions(), this.k.retained(sessionId), this.k.keepers(sessionId)], [
      sessionId, userId,
    ])) as string[] | null;
    if (!res) return null;
    const [raw, ended, ...keepers] = res.map(String);
    return { rec: parseRec(raw)!, keepers, mutual: keepers.length >= 2, ended: ended === "1" };
  }

  async getKeepers(sessionId: string) {
    return (await this.r.smembers(this.k.keepers(sessionId))) ?? [];
  }

  async finalizeKept(sessionId: string) {
    return parseRec(await this.r.eval(FINALIZE_KEPT, this.sessionKeys(sessionId), [sessionId]));
  }

  async unavoid(a: string, b: string) {
    await this.r.zrem(this.k.avoid(), a < b ? `${a}|${b}` : `${b}|${a}`);
  }

  async appendMessage(sessionId: string, msg: ChatMsg) {
    const res = await this.r.eval(
      APPEND_MESSAGE,
      [this.k.sessions(), this.k.msgs(sessionId), this.k.reacts(sessionId)],
      [sessionId, JSON.stringify(msg), String(CHAT_TTL_SECONDS), String(CHAT_MAX_MESSAGES)],
    );
    return Number(res) === 1;
  }

  async getMessages(sessionId: string) {
    const [raw, reacts] = await Promise.all([
      this.r.lrange(this.k.msgs(sessionId), 0, -1),
      this.r.hgetall(this.k.reacts(sessionId)),
    ]);
    const msgs = raw.map((x) => (typeof x === "string" ? JSON.parse(x) : x) as ChatMsg);
    for (const [field, emoji] of Object.entries(reacts ?? {})) {
      const [msgId, uid] = field.split("|");
      const m = msgs.find((x) => x.id === msgId);
      if (m) m.reactions = { ...(m.reactions ?? {}), [uid]: emoji };
    }
    return msgs;
  }

  async react(sessionId: string, msgId: string, userId: string, emoji: string | null) {
    const res = await this.r.eval(
      REACT,
      [this.k.sessions(), this.k.reacts(sessionId)],
      [sessionId, `${msgId}|${userId}`, emoji ?? "", String(CHAT_TTL_SECONDS)],
    );
    return Number(res) === 1;
  }

  async liveStats(now: number, onlineMs: number) {
    const [seen, friends, dating, talk, activeChats] = await Promise.all([
      this.r.hgetall(this.k.seen()), this.r.zcard(this.k.q("friends")), this.r.zcard(this.k.q("dating")),
      this.r.zcard(this.k.q("talk")), this.r.hlen(this.k.sessions()),
    ]);
    const online = Object.values(seen ?? {}).filter((t) => now - Number(t) <= onlineMs).length;
    return { online, queued: { friends: Number(friends), dating: Number(dating), talk: Number(talk) }, activeChats: Number(activeChats) };
  }

  async reset() {
    await this.r.flushPrefix(this.prefix);
  }
}

function parseRec(res: unknown): SessionRec | null {
  if (!res) return null;
  if (typeof res === "string") return JSON.parse(res) as SessionRec;
  return res as SessionRec; // Upstash may auto-parse JSON
}
