import "server-only";
import { z } from "zod";
import { REACTION_EMOJIS } from "@/lib/chat";
import { backend, type Profile } from "../backend";
import { ApiError } from "../chat/service";
import { CHAT_STALE_MS, matchStore } from "../match";
import { publish } from "../realtime/publish";
import { rateLimit } from "../ratelimit";

/** DMs between kept connections. validate → rate-limit → authorize (RLS) → act. */

const PAGE = 50;

async function limit(name: string, uid: string, n: number, window: `${number} ${"s" | "m"}`) {
  if (!(await rateLimit(name, uid, n, window))) throw new ApiError(429, "tooMany");
}

async function requireThread(uid: string, threadId: string) {
  const t = await backend().getThread(uid, threadId);
  if (!t) throw new ApiError(404, "noThread");
  return t;
}

const cleanText = (s: string) =>
  s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").replace(/\n{3,}/g, "\n\n").trim();

/** Prefix search over the caller's own connections only (CLAUDE.md rule 3). */
export async function list(viewer: Profile, input: unknown) {
  const { q } = z.object({ q: z.string().max(40).optional() }).parse(input);
  await limit("dm_list", viewer.id, 60, "1 m");
  const needle = (q ?? "").trim().toLowerCase().replace(/^@/, "");
  const threads = await backend().listThreads(viewer.id);
  return { threads: needle ? threads.filter((t) => t.partner.username.startsWith(needle)) : threads };
}

export async function open(viewer: Profile, input: unknown) {
  const { threadId, before } = z
    .object({ threadId: z.uuid(), before: z.number().int().positive().nullable().optional() })
    .parse(input);
  await limit("dm_open", viewer.id, 60, "1 m");
  const thread = await requireThread(viewer.id, threadId);
  const messages = await backend().listMessages(viewer.id, threadId, before ?? null, PAGE);
  const seen = thread.partner.hide_online ? null : await (await matchStore()).lastSeen(thread.partner.id);
  return {
    thread,
    messages,
    hasMore: messages.length === PAGE,
    presence: seen === null ? null : { online: Date.now() - seen < CHAT_STALE_MS, lastSeen: seen },
  };
}

export async function send(viewer: Profile, input: unknown) {
  const { threadId, clientId, body, replyTo } = z
    .object({
      threadId: z.uuid(),
      clientId: z.uuid(),
      body: z.string().max(4000).transform(cleanText).pipe(z.string().min(1).max(2000)),
      replyTo: z.uuid().nullable().optional(),
    })
    .parse(input);
  await limit("dm_send", viewer.id, 30, "10 s");
  const thread = await requireThread(viewer.id, threadId);
  const msg = await backend().sendDm(viewer.id, threadId, { id: clientId, body, replyTo: replyTo ?? null });
  if (!msg) throw new ApiError(403, "cantMessage");
  await (await matchStore()).touch(viewer.id, Date.now());
  await publish([viewer.id, thread.partner.id], { type: "dm_message", threadId, msg });
  return { msg };
}

export async function typing(viewer: Profile, input: unknown) {
  const { threadId } = z.object({ threadId: z.uuid() }).parse(input);
  await limit("dm_typing", viewer.id, 40, "1 m");
  const thread = await requireThread(viewer.id, threadId);
  await publish([thread.partner.id], { type: "dm_typing", threadId });
  return { ok: true };
}

export async function react(viewer: Profile, input: unknown) {
  const { threadId, msgId, emoji } = z
    .object({ threadId: z.uuid(), msgId: z.uuid(), emoji: z.enum(REACTION_EMOJIS).nullable() })
    .parse(input);
  await limit("dm_react", viewer.id, 30, "10 s");
  const thread = await requireThread(viewer.id, threadId);
  if (!(await backend().reactDm(viewer.id, threadId, msgId, emoji))) throw new ApiError(404, "noMessage");
  await publish([viewer.id, thread.partner.id], { type: "dm_reaction", threadId, msgId, userId: viewer.id, emoji });
  return { ok: true };
}

export async function read(viewer: Profile, input: unknown) {
  const { threadId } = z.object({ threadId: z.uuid() }).parse(input);
  await limit("dm_read", viewer.id, 60, "1 m");
  const thread = await requireThread(viewer.id, threadId);
  const at = await backend().markRead(viewer.id, threadId);
  if (at) await publish([thread.partner.id, viewer.id], { type: "dm_read", threadId, at, by: viewer.id });
  return { at };
}

export async function settings(viewer: Profile, input: unknown) {
  const { threadId, ...flags } = z
    .object({ threadId: z.uuid(), pinned: z.boolean().optional(), archived: z.boolean().optional(), muted: z.boolean().optional() })
    .parse(input);
  await limit("dm_settings", viewer.id, 30, "1 m");
  if (!(await backend().setThreadFlags(viewer.id, threadId, flags))) throw new ApiError(404, "noThread");
  return { ok: true };
}

export async function remove(viewer: Profile, input: unknown) {
  const { threadId } = z.object({ threadId: z.uuid() }).parse(input);
  await limit("dm_remove", viewer.id, 10, "1 m");
  const partnerId = await backend().removeConnection(viewer.id, threadId);
  if (!partnerId) throw new ApiError(404, "noThread");
  await (await matchStore()).unavoid(viewer.id, partnerId); // they may meet again at random
  await publish([partnerId], { type: "dm_removed", threadId });
  return { ok: true };
}

export async function unread(viewer: Profile) {
  const threads = await backend().listThreads(viewer.id);
  return { total: threads.filter((t) => !t.archived && !t.muted).reduce((n, t) => n + t.unread, 0) };
}
