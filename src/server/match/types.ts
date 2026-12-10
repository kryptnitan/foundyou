import type { Gender, Mode } from "@/lib/constants";

/** What we know about someone waiting in a queue. Lives only in Redis/memory. */
export type Ticket = {
  userId: string;
  mode: Mode;
  interests: string[];
  languages: string[];
  /** Dating only (age is computed server-side from DOB and never shown to anyone). */
  gender: Gender;
  seeking: Gender[];
  age: number;
  ageMin: number;
  ageMax: number;
  joinedAt: number;
};

export type SessionRec = {
  id: string;
  mode: Mode;
  /** a = the person who was waiting, b = the person whose search completed the match */
  a: string;
  b: string;
  startedAt: number;
};

export type ChatMsg = {
  id: string;
  senderId: string;
  kind: "text" | "icebreaker";
  body?: string;
  /** icebreaker index; rendered in each viewer's own language */
  key?: number;
  replyTo?: string;
  at: number;
  reactions?: Record<string, string>; // userId -> emoji
};

export type MatchTuning = {
  /** After this long in the queue, accept partners with nothing in common. */
  relaxAfterMs: number;
  /** A queued user with no heartbeat for this long is dropped. */
  staleMs: number;
  /** After a chat ends, the same pair won't be re-matched for this long. */
  avoidMs: number;
  /** If someone tapped Keep, an ended chat is held this long so the other person can Keep too. */
  keepWindowMs: number;
};

export const DEFAULT_TUNING: MatchTuning = {
  relaxAfterMs: 10_000, staleMs: 30_000, avoidMs: 10 * 60_000, keepWindowMs: 10 * 60_000,
};

export type EndResult = SessionRec & { retained: boolean };
export type KeepResult = { rec: SessionRec; keepers: string[]; mutual: boolean; ended: boolean };

/** Chats: TTL of ephemeral messages after last activity; max messages kept. */
export const CHAT_TTL_SECONDS = 30 * 60;
export const CHAT_MAX_MESSAGES = 500;
/** A chat partner with no heartbeat for this long is considered gone. */
export const CHAT_STALE_MS = 60_000;

export interface MatchStore {
  readonly kind: "memory" | "redis";
  enqueue(t: Ticket, now: number): Promise<void>;
  /** Atomically pair `userId` with the best waiting partner. Returns the new (or existing) session. */
  tryMatch(userId: string, mode: Mode, sessionId: string, now: number, tuning?: MatchTuning): Promise<SessionRec | null>;
  cancel(userId: string, mode: Mode): Promise<void>;
  isQueued(userId: string, mode: Mode): Promise<boolean>;
  getActive(userId: string): Promise<SessionRec | null>;
  touch(userId: string, now: number): Promise<void>;
  lastSeen(userId: string): Promise<number | null>;
  /**
   * Ends the session if `userId` is in it. If nobody tapped Keep, its messages are deleted immediately;
   * otherwise they're held for the keep window (retained = true). Returns null if not a participant.
   */
  endSession(sessionId: string, userId: string, now: number, tuning?: MatchTuning): Promise<EndResult | null>;
  /** Record a Keep tap on an active or retained session. `mutual` = both people have now kept it. */
  keep(sessionId: string, userId: string): Promise<KeepResult | null>;
  getKeepers(sessionId: string): Promise<string[]>;
  /** After the kept chat is safely in Postgres: delete it from Redis and never random-match this pair again. */
  finalizeKept(sessionId: string): Promise<SessionRec | null>;
  /** Allow a pair to be random-matched again (e.g. after removing a connection). */
  unavoid(a: string, b: string): Promise<void>;
  /** For the admin dashboard: people online (heartbeat within `onlineMs`), queue sizes, active chats. */
  liveStats(now: number, onlineMs: number): Promise<{ online: number; queued: Record<Mode, number>; activeChats: number }>;
  /** Appends only if the session is still active. */
  appendMessage(sessionId: string, msg: ChatMsg): Promise<boolean>;
  getMessages(sessionId: string): Promise<ChatMsg[]>;
  react(sessionId: string, msgId: string, userId: string, emoji: string | null): Promise<boolean>;
  /** Test helper: wipe everything. */
  reset(): Promise<void>;
}
