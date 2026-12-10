import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { EndReason } from "@/lib/events";
import { ageOn, modeSchema } from "@/lib/validation";
import { ICEBREAKER_COUNT, REACTION_EMOJIS } from "@/lib/chat";
import { backend, type Profile } from "../backend";
import type { PublicProfile } from "../backend/types";
import { matchStore, CHAT_STALE_MS, type ChatMsg, type SessionRec } from "../match";
import { publish } from "../realtime/publish";
import { rateLimit } from "../ratelimit";

/**
 * Random-chat service. Every public function follows CLAUDE.md rule 7:
 * validate (Zod) → rate-limit → authorize → act.
 */

export class ApiError extends Error {
  constructor(public status: number, public code: string) {
    super(code);
  }
}

export type SessionView = {
  id: string;
  mode: SessionRec["mode"];
  startedAt: number;
  partner: PublicProfile;
  messages: ChatMsg[];
  /** user ids who tapped Keep */
  keepers: string[];
};
export type ChatState = { status: "idle" } | { status: "waiting" } | { status: "matched"; session: SessionView };

const partnerOf = (rec: SessionRec, me: string) => (rec.a === me ? rec.b : rec.a);

async function limit(name: string, uid: string, n: number, window: `${number} ${"s" | "m"}`) {
  if (!(await rateLimit(name, uid, n, window))) throw new ApiError(429, "tooMany");
}

async function toView(rec: SessionRec, me: string): Promise<SessionView> {
  const store = await matchStore();
  const [partner, messages, keepers] = await Promise.all([
    backend().getPublicProfile(partnerOf(rec, me)),
    store.getMessages(rec.id),
    store.getKeepers(rec.id),
  ]);
  if (!partner) throw new ApiError(410, "partnerGone");
  return { id: rec.id, mode: rec.mode, startedAt: rec.startedAt, partner, messages, keepers };
}

async function endAndNotify(rec: SessionRec, endedBy: string | null, reason: EndReason, now = Date.now()) {
  const store = await matchStore();
  const ended = await store.endSession(rec.id, endedBy ?? rec.a, now);
  if (!ended) return; // someone else already ended it
  await backend().recordSessionEnd(rec.id, endedBy, reason);
  const notify = endedBy ? [partnerOf(rec, endedBy)] : [rec.a, rec.b];
  await publish(notify, { type: "ended", sessionId: rec.id, reason, retained: ended.retained });
}

/** Admin action: pull a user out of any queue and end their current chat (partner is notified). */
export async function forceEnd(userId: string) {
  const store = await matchStore();
  for (const m of ["friends", "dating", "talk"] as const) await store.cancel(userId, m);
  const rec = await store.getActive(userId);
  if (rec) await endAndNotify(rec, userId, "left");
}

/** Returns the caller's active session, ending it first if the partner has vanished. */
async function liveSession(uid: string, now = Date.now()) {
  const store = await matchStore();
  const rec = await store.getActive(uid);
  if (!rec) return null;
  const seen = await store.lastSeen(partnerOf(rec, uid));
  if (seen === null || now - seen > CHAT_STALE_MS) {
    await endAndNotify(rec, null, "disconnected", now);
    return null;
  }
  return rec;
}

async function requireSession(uid: string, sessionId: string) {
  const rec = await liveSession(uid);
  if (!rec || rec.id !== sessionId) throw new ApiError(409, "notInSession");
  return rec;
}

// ─────────────────────────────────────────────────────────── matching

export async function find(viewer: Profile, input: unknown): Promise<ChatState> {
  const { mode } = z.object({ mode: modeSchema }).parse(input);
  await limit("find", viewer.id, 40, "1 m");
  if (viewer.status !== "active") throw new ApiError(403, "suspended");

  const store = await matchStore();
  const now = Date.now();
  await store.touch(viewer.id, now);
  const existing = await liveSession(viewer.id, now);
  if (existing) return { status: "matched", session: await toView(existing, viewer.id) };

  const prefs = await backend().getPrivate(viewer.id);
  if (!prefs) throw new ApiError(403, "noProfile");
  await store.enqueue(
    {
      userId: viewer.id, mode, interests: viewer.interests, languages: viewer.languages,
      gender: prefs.gender, seeking: prefs.seeking, age: ageOn(prefs.dob), ageMin: prefs.age_min, ageMax: prefs.age_max,
      joinedAt: now,
    },
    now,
  );
  const rec = await store.tryMatch(viewer.id, mode, randomUUID(), now);
  if (!rec) return { status: "waiting" };

  if (rec.b === viewer.id && rec.startedAt === now) {
    // We just created this match: persist metadata (never content) and tell the partner.
    await backend().recordSessionStart(rec);
    await publish([rec.a], { type: "matched", sessionId: rec.id });
  }
  return { status: "matched", session: await toView(rec, viewer.id) };
}

export async function cancel(viewer: Profile, input: unknown) {
  const { mode } = z.object({ mode: modeSchema }).parse(input);
  await (await matchStore()).cancel(viewer.id, mode);
  return { ok: true };
}

/** Called every ~10s while searching or chatting. Keeps the user "present". */
export async function heartbeat(viewer: Profile): Promise<ChatState> {
  await limit("heartbeat", viewer.id, 30, "1 m");
  const store = await matchStore();
  await store.touch(viewer.id, Date.now());
  const rec = await liveSession(viewer.id);
  return rec ? { status: "matched", session: await toView(rec, viewer.id) } : { status: "idle" };
}

export async function state(viewer: Profile): Promise<ChatState> {
  await limit("state", viewer.id, 60, "1 m");
  const rec = await liveSession(viewer.id);
  return rec ? { status: "matched", session: await toView(rec, viewer.id) } : { status: "idle" };
}

// ─────────────────────────────────────────────────────────── chatting

const cleanText = (s: string) =>
  s
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "") // control chars (keep \n, \t)
    .replace(/\n{3,}/g, "\n\n")
    .trim();

const sendSchema = z.union([
  z.object({
    sessionId: z.uuid(),
    clientId: z.uuid(),
    body: z.string().max(4000).transform(cleanText).pipe(z.string().min(1).max(1000)),
    replyTo: z.string().max(64).optional(),
  }),
  z.object({
    sessionId: z.uuid(),
    clientId: z.uuid(),
    icebreaker: z.number().int().min(0).max(ICEBREAKER_COUNT - 1),
  }),
]);

export async function send(viewer: Profile, input: unknown) {
  const data = sendSchema.parse(input);
  await limit("send", viewer.id, 20, "10 s");
  const rec = await requireSession(viewer.id, data.sessionId);

  const msg: ChatMsg =
    "icebreaker" in data
      ? { id: data.clientId, senderId: viewer.id, kind: "icebreaker", key: data.icebreaker, at: Date.now() }
      : { id: data.clientId, senderId: viewer.id, kind: "text", body: data.body, replyTo: data.replyTo, at: Date.now() };
  const store = await matchStore();
  if (!(await store.appendMessage(rec.id, msg))) throw new ApiError(409, "notInSession");
  await store.touch(viewer.id, msg.at);
  await publish([rec.a, rec.b], { type: "message", sessionId: rec.id, msg });
  return { msg };
}

const idsSchema = z.object({ sessionId: z.uuid() });

export async function typing(viewer: Profile, input: unknown) {
  const { sessionId } = idsSchema.parse(input);
  await limit("typing", viewer.id, 40, "1 m");
  const rec = await requireSession(viewer.id, sessionId);
  await publish([partnerOf(rec, viewer.id)], { type: "typing", sessionId });
  return { ok: true };
}

export async function react(viewer: Profile, input: unknown) {
  const { sessionId, msgId, emoji } = z
    .object({ sessionId: z.uuid(), msgId: z.uuid(), emoji: z.enum(REACTION_EMOJIS).nullable() })
    .parse(input);
  await limit("react", viewer.id, 30, "10 s");
  const rec = await requireSession(viewer.id, sessionId);
  if (!(await (await matchStore()).react(sessionId, msgId, viewer.id, emoji))) throw new ApiError(404, "noMessage");
  await publish([rec.a, rec.b], { type: "reaction", sessionId, msgId, userId: viewer.id, emoji });
  return { ok: true };
}

export async function seen(viewer: Profile, input: unknown) {
  const { sessionId, msgId } = z.object({ sessionId: z.uuid(), msgId: z.uuid() }).parse(input);
  await limit("seen", viewer.id, 60, "1 m");
  const rec = await requireSession(viewer.id, sessionId);
  await publish([partnerOf(rec, viewer.id)], { type: "seen", sessionId, msgId });
  return { ok: true };
}

export async function leave(viewer: Profile, input: unknown) {
  const { sessionId, reason } = z
    .object({ sessionId: z.uuid(), reason: z.enum(["skipped", "left"]) })
    .parse(input);
  await limit("leave", viewer.id, 30, "1 m");
  const store = await matchStore();
  const rec = await store.getActive(viewer.id);
  if (rec && rec.id === sessionId) await endAndNotify(rec, viewer.id, reason);
  return { ok: true };
}

// ─────────────────────────────────────────────────────────── keep

/**
 * Tap Keep (during the chat, or within 10 minutes after it ended if the other person had kept it).
 * When both have kept it, the chat is copied to Postgres in one transaction, removed from Redis,
 * and both people are sent to their new DM.
 */
export async function keep(viewer: Profile, input: unknown) {
  const { sessionId } = idsSchema.parse(input);
  await limit("keep", viewer.id, 20, "1 m");
  const store = await matchStore();
  const res = await store.keep(sessionId, viewer.id);
  if (!res) throw new ApiError(409, "notInSession");
  const { rec } = res;

  if (!res.mutual) {
    await publish([partnerOf(rec, viewer.id)], { type: "keep", sessionId, by: viewer.id });
    return { status: "pending" as const, keepers: res.keepers };
  }

  // Both kept it. Safe to run twice (keep_session is idempotent) if both tapped at the same instant.
  const messages = await store.getMessages(sessionId);
  const threadId = await backend().keepSession(rec, messages);
  await store.finalizeKept(sessionId);
  await publish([rec.a, rec.b], { type: "kept", sessionId, threadId });
  return { status: "kept" as const, threadId };
}
