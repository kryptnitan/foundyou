import type { Mode } from "@/lib/constants";
import { affinity, eligible, pairKey } from "./scoring";
import {
  CHAT_MAX_MESSAGES, DEFAULT_TUNING, type ChatMsg, type EndResult, type KeepResult, type MatchStore, type MatchTuning,
  type SessionRec, type Ticket,
} from "./types";

/**
 * In-process store for demo mode and unit tests. JavaScript is single-threaded,
 * so each method is naturally atomic. Production uses RedisStore (match.lua).
 */
export class MemoryStore implements MatchStore {
  readonly kind = "memory" as const;
  private queues = new Map<Mode, string[]>(); // oldest first
  private tickets = new Map<string, Ticket>();
  private seen = new Map<string, number>();
  private avoid = new Map<string, number>(); // pairKey -> expires
  private sessions = new Map<string, SessionRec>();
  private active = new Map<string, string>(); // userId -> sessionId
  private msgs = new Map<string, ChatMsg[]>();
  private keepers = new Map<string, Set<string>>();
  /** Ended sessions held for the keep window: sessionId -> [rec, expiresAt] */
  private retained = new Map<string, [SessionRec, number]>();

  private liveOrRetained(sessionId: string): [SessionRec, boolean] | null {
    const live = this.sessions.get(sessionId);
    if (live) return [live, false];
    const r = this.retained.get(sessionId);
    if (r && r[1] > Date.now()) return [r[0], true];
    if (r) this.purge(sessionId);
    return null;
  }
  private purge(sessionId: string) {
    this.retained.delete(sessionId);
    this.msgs.delete(sessionId);
    this.keepers.delete(sessionId);
  }

  private q(mode: Mode) {
    let q = this.queues.get(mode);
    if (!q) this.queues.set(mode, (q = []));
    return q;
  }
  private dequeue(userId: string, mode: Mode) {
    const q = this.q(mode);
    const i = q.indexOf(userId);
    if (i >= 0) q.splice(i, 1);
    this.tickets.delete(userId);
  }

  async enqueue(t: Ticket, now: number) {
    for (const m of this.queues.keys()) if (m !== t.mode) this.dequeue(t.userId, m);
    const q = this.q(t.mode);
    const existing = this.tickets.get(t.userId);
    // Re-enqueueing keeps your place in line.
    this.tickets.set(t.userId, existing && existing.mode === t.mode ? { ...t, joinedAt: existing.joinedAt } : t);
    if (!q.includes(t.userId)) q.push(t.userId);
    this.seen.set(t.userId, now);
  }

  async tryMatch(userId: string, mode: Mode, sessionId: string, now: number, tuning: MatchTuning = DEFAULT_TUNING) {
    const cur = this.active.get(userId);
    if (cur && this.sessions.has(cur)) return this.sessions.get(cur)!;
    const me = this.tickets.get(userId);
    if (!me || me.mode !== mode) return null;
    for (const [k, exp] of this.avoid) if (exp <= now) this.avoid.delete(k);

    const q = this.q(mode);
    let best: Ticket | null = null;
    let bestScore = -1;
    for (const c of [...q].slice(0, 100)) {
      if (c === userId) continue;
      const seen = this.seen.get(c);
      if (seen === undefined || now - seen > tuning.staleMs || this.active.has(c)) {
        this.dequeue(c, mode);
        continue;
      }
      const t = this.tickets.get(c);
      if (!t) {
        this.dequeue(c, mode);
        continue;
      }
      if (this.avoid.has(pairKey(userId, c))) continue;
      if (!eligible(me, t, now, tuning.relaxAfterMs)) continue;
      const s = affinity(me, t);
      if (s > bestScore) {
        best = t;
        bestScore = s;
      }
    }
    if (!best) return null;
    this.dequeue(userId, mode);
    this.dequeue(best.userId, mode);
    const rec: SessionRec = { id: sessionId, mode, a: best.userId, b: userId, startedAt: now };
    this.sessions.set(sessionId, rec);
    this.active.set(userId, sessionId);
    this.active.set(best.userId, sessionId);
    return rec;
  }

  async cancel(userId: string, mode: Mode) {
    this.dequeue(userId, mode);
  }
  async isQueued(userId: string, mode: Mode) {
    return this.q(mode).includes(userId);
  }
  async getActive(userId: string) {
    const id = this.active.get(userId);
    return (id && this.sessions.get(id)) || null;
  }
  async touch(userId: string, now: number) {
    this.seen.set(userId, now);
  }
  async lastSeen(userId: string) {
    return this.seen.get(userId) ?? null;
  }

  async endSession(sessionId: string, userId: string, now: number, tuning: MatchTuning = DEFAULT_TUNING): Promise<EndResult | null> {
    const rec = this.sessions.get(sessionId);
    if (!rec || (rec.a !== userId && rec.b !== userId)) return null;
    this.sessions.delete(sessionId);
    for (const u of [rec.a, rec.b]) if (this.active.get(u) === sessionId) this.active.delete(u);
    const key = pairKey(rec.a, rec.b);
    if (this.avoid.get(key) !== Infinity) this.avoid.set(key, now + tuning.avoidMs);
    const retained = (this.keepers.get(sessionId)?.size ?? 0) > 0;
    if (retained) this.retained.set(sessionId, [rec, Date.now() + tuning.keepWindowMs]);
    else this.purge(sessionId); // ephemeral: gone for good
    return { ...rec, retained };
  }

  async keep(sessionId: string, userId: string): Promise<KeepResult | null> {
    const found = this.liveOrRetained(sessionId);
    if (!found) return null;
    const [rec, ended] = found;
    if (rec.a !== userId && rec.b !== userId) return null;
    const set = this.keepers.get(sessionId) ?? new Set<string>();
    set.add(userId);
    this.keepers.set(sessionId, set);
    return { rec, keepers: [...set], mutual: set.size >= 2, ended };
  }

  async getKeepers(sessionId: string) {
    return [...(this.keepers.get(sessionId) ?? [])];
  }

  async finalizeKept(sessionId: string) {
    const found = this.liveOrRetained(sessionId);
    if (!found) return null;
    const [rec] = found;
    this.sessions.delete(sessionId);
    for (const u of [rec.a, rec.b]) if (this.active.get(u) === sessionId) this.active.delete(u);
    this.avoid.set(pairKey(rec.a, rec.b), Infinity); // kept pairs talk in DMs, never random-matched again
    this.purge(sessionId);
    return rec;
  }

  async unavoid(a: string, b: string) {
    this.avoid.delete(pairKey(a, b));
  }

  async liveStats(now: number, onlineMs: number) {
    let online = 0;
    for (const t of this.seen.values()) if (now - t <= onlineMs) online++;
    return {
      online,
      queued: { friends: this.q("friends").length, dating: this.q("dating").length, talk: this.q("talk").length },
      activeChats: this.sessions.size,
    };
  }

  async appendMessage(sessionId: string, msg: ChatMsg) {
    if (!this.sessions.has(sessionId)) return false;
    const list = this.msgs.get(sessionId) ?? [];
    list.push(msg);
    if (list.length > CHAT_MAX_MESSAGES) list.splice(0, list.length - CHAT_MAX_MESSAGES);
    this.msgs.set(sessionId, list);
    return true;
  }
  async getMessages(sessionId: string) {
    if (!this.liveOrRetained(sessionId)) return [];
    return structuredClone(this.msgs.get(sessionId) ?? []);
  }
  async react(sessionId: string, msgId: string, userId: string, emoji: string | null) {
    const m = this.msgs.get(sessionId)?.find((x) => x.id === msgId);
    if (!m || !this.sessions.has(sessionId)) return false;
    m.reactions = { ...(m.reactions ?? {}) };
    if (emoji) m.reactions[userId] = emoji;
    else delete m.reactions[userId];
    return true;
  }
  async reset() {
    for (const k of Object.keys(this) as (keyof this)[]) {
      const v = this[k];
      if (v instanceof Map) v.clear();
    }
  }
}
