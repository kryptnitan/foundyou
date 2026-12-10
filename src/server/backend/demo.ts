import "server-only";
import { createHmac, randomBytes, randomUUID, scryptSync, timingSafeEqual } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { cookies } from "next/headers";
import { RESERVED_USERNAMES } from "@/lib/constants";
import { ageOn, usernameChangeAvailableAt } from "@/lib/validation";
import type { Backend, DmMessage, PrivateProfile, Profile, Result, ThreadSummary } from "./types";

/**
 * DEMO BACKEND — lets you run and click through FoundYou with zero setup.
 * Stores everything in .data/demo-db.json. Mirrors the database rules
 * (unique/reserved usernames, 18+, 30-day username cooldown). Never used in production.
 */

type DemoUser = { id: string; email?: string; passwordHash: string };
type DemoConnection = { id: string; low: string; high: string; status: "kept" | "removed"; createdAt: number };
type DemoThread = { id: string; connectionId: string; createdAt: number };
type DemoMember = { threadId: string; userId: string; pinned: boolean; archived: boolean; muted: boolean; lastReadAt: number | null };
type DemoDb = {
  users: DemoUser[]; profiles: Profile[]; private: PrivateProfile[];
  connections?: DemoConnection[]; threads?: DemoThread[]; members?: DemoMember[]; messages?: DmMessage[];
};

const FILE = path.join(process.cwd(), ".data", "demo-db.json");
const COOKIE = "fy_demo_session";
const SECRET = process.env.DEMO_SESSION_SECRET || "foundyou-demo-secret-change-me";

function load(): Required<DemoDb> {
  let db: DemoDb;
  try {
    db = JSON.parse(readFileSync(FILE, "utf8")) as DemoDb;
  } catch {
    db = { users: [], profiles: [], private: [] };
  }
  return { connections: [], threads: [], members: [], messages: [], ...db };
}

/** Mirrors the DB's is_thread_member(): member AND connection still kept. */
function membership(db: Required<DemoDb>, userId: string, threadId: string) {
  const th = db.threads.find((t) => t.id === threadId);
  const conn = th && db.connections.find((c) => c.id === th.connectionId);
  if (!th || !conn || conn.status !== "kept") return null;
  const me = db.members.find((m) => m.threadId === threadId && m.userId === userId);
  const other = db.members.find((m) => m.threadId === threadId && m.userId !== userId);
  return me && other ? { th, conn, me, other } : null;
}
function save(db: DemoDb) {
  mkdirSync(path.dirname(FILE), { recursive: true });
  writeFileSync(FILE, JSON.stringify(db, null, 2));
}

function hashPassword(pw: string) {
  const salt = randomBytes(16);
  return `${salt.toString("hex")}:${scryptSync(pw, salt, 32).toString("hex")}`;
}
function verifyPassword(pw: string, stored: string) {
  const [salt, hash] = stored.split(":");
  const a = Buffer.from(hash, "hex");
  const b = scryptSync(pw, Buffer.from(salt, "hex"), 32);
  return a.length === b.length && timingSafeEqual(a, b);
}

function sign(id: string) {
  return `${id}.${createHmac("sha256", SECRET).update(id).digest("hex")}`;
}
function unsign(token: string | undefined) {
  if (!token) return null;
  const i = token.lastIndexOf(".");
  const id = token.slice(0, i);
  return token === sign(id) ? id : null;
}

async function setSession(id: string | null) {
  const store = await cookies();
  if (id) {
    store.set(COOKIE, sign(id), { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 30 });
  } else {
    store.delete(COOKIE);
  }
}

function usernameError(db: DemoDb, username: string, exceptId?: string): Result | null {
  if (RESERVED_USERNAMES.has(username)) return { ok: false, error: "usernameReserved" };
  if (db.profiles.some((p) => p.username === username && p.id !== exceptId)) return { ok: false, error: "usernameTaken" };
  return null;
}

function newProfile(id: string, username: string): Profile {
  return {
    id, username, avatar_emoji: "🙂", avatar_color: "sunshine", bio: "", country: null,
    interests: [], languages: [], hide_online: false, last_mode: "friends", role: "user",
    status: "active", username_changed_at: null, created_at: new Date().toISOString(),
  };
}

const OK: Result = { ok: true, data: undefined };

export const demoBackend: Backend = {
  kind: "demo",

  async getSessionUser() {
    const id = unsign((await cookies()).get(COOKIE)?.value);
    if (!id) return null;
    return load().users.some((u) => u.id === id) ? { id } : null;
  },

  async signUp({ username, password, email, dob }) {
    const db = load();
    const err = usernameError(db, username);
    if (err) return err;
    if (email && db.users.some((u) => u.email === email)) return { ok: false, error: "emailTaken" };
    if (ageOn(dob) < 18) return { ok: false, error: "underage" };
    const id = randomUUID();
    db.users.push({ id, email, passwordHash: hashPassword(password) });
    db.profiles.push(newProfile(id, username));
    db.private.push({ user_id: id, dob, gender: "unspecified", seeking: [], age_min: 18, age_max: 99 });
    save(db);
    await setSession(id);
    return OK;
  },

  async signIn(identifier, password) {
    const db = load();
    const ident = identifier.trim().toLowerCase();
    const user = ident.includes("@")
      ? db.users.find((u) => u.email === ident)
      : db.users.find((u) => u.id === db.profiles.find((p) => p.username === ident)?.id);
    if (!user || !verifyPassword(password, user.passwordHash)) return { ok: false, error: "invalidCredentials" };
    const prof = db.profiles.find((p) => p.id === user.id);
    if (prof && prof.status !== "active") return { ok: false, error: "suspended" };
    await setSession(user.id);
    return OK;
  },

  async signOut() {
    await setSession(null);
  },

  async createProfile(userId, { username, dob }) {
    const db = load();
    const err = usernameError(db, username);
    if (err) return err;
    if (ageOn(dob) < 18) return { ok: false, error: "underage" };
    db.profiles.push(newProfile(userId, username));
    db.private.push({ user_id: userId, dob, gender: "unspecified", seeking: [], age_min: 18, age_max: 99 });
    save(db);
    return OK;
  },

  async getProfile(userId) {
    return load().profiles.find((p) => p.id === userId) ?? null;
  },

  async getPrivate(userId) {
    return load().private.find((p) => p.user_id === userId) ?? null;
  },

  async updateProfile(userId, input) {
    const db = load();
    const p = db.profiles.find((x) => x.id === userId);
    if (!p) return { ok: false, error: "generic" };
    Object.assign(p, input);
    save(db);
    return OK;
  },

  async changeUsername(userId, username) {
    const db = load();
    const p = db.profiles.find((x) => x.id === userId);
    if (!p) return { ok: false, error: "generic" };
    if (p.username === username) return OK;
    if (usernameChangeAvailableAt(p.username_changed_at)) return { ok: false, error: "usernameCooldown" };
    const err = usernameError(db, username, userId);
    if (err) return err;
    p.username = username;
    p.username_changed_at = new Date().toISOString();
    save(db);
    return OK;
  },

  async updateDatingPrefs(userId, input) {
    const db = load();
    const p = db.private.find((x) => x.user_id === userId);
    if (!p) return { ok: false, error: "generic" };
    Object.assign(p, input);
    save(db);
    return OK;
  },

  async setLastMode(userId, mode) {
    const db = load();
    const p = db.profiles.find((x) => x.id === userId);
    if (p) {
      p.last_mode = mode;
      save(db);
    }
    return OK;
  },

  async googleSignInUrl() {
    return null; // Google sign-in needs Supabase.
  },

  async getPublicProfile(userId) {
    const p = load().profiles.find((x) => x.id === userId);
    if (!p) return null;
    const { id, username, avatar_emoji, avatar_color, bio, country, interests, languages } = p;
    return { id, username, avatar_emoji, avatar_color, bio, country, interests, languages };
  },

  // Demo mode keeps no session history (matches live only in memory).
  async recordSessionStart() {},
  async recordSessionEnd() {},

  // ── Keep + DMs (same rules as supabase/migrations/20261210000003_keep_and_dms.sql)

  async keepSession(rec, messages) {
    const db = load();
    const [low, high] = rec.a < rec.b ? [rec.a, rec.b] : [rec.b, rec.a];
    let conn = db.connections.find((c) => c.low === low && c.high === high);
    if (!conn) {
      conn = { id: randomUUID(), low, high, status: "kept", createdAt: Date.now() };
      db.connections.push(conn);
    }
    conn.status = "kept";
    let th = db.threads.find((t) => t.connectionId === conn.id);
    if (!th) {
      th = { id: randomUUID(), connectionId: conn.id, createdAt: Date.now() };
      db.threads.push(th);
    }
    for (const u of [rec.a, rec.b]) {
      const m = db.members.find((x) => x.threadId === th.id && x.userId === u);
      if (m) Object.assign(m, { archived: false, lastReadAt: Date.now() });
      else db.members.push({ threadId: th.id, userId: u, pinned: false, archived: false, muted: false, lastReadAt: Date.now() });
    }
    const ids = new Set(db.messages.map((m) => m.id));
    for (const m of messages) {
      if (ids.has(m.id) || (m.senderId !== rec.a && m.senderId !== rec.b)) continue;
      if (m.kind !== "icebreaker" && !m.body) continue;
      const reactions = Object.fromEntries(Object.entries(m.reactions ?? {}).filter(([u]) => u === rec.a || u === rec.b));
      db.messages.push({
        id: m.id, threadId: th.id, senderId: m.senderId, kind: m.kind === "icebreaker" ? "system" : "text",
        body: m.kind === "icebreaker" ? `ib:${rec.mode}:${m.key}` : m.body!.slice(0, 2000),
        replyTo: null, at: m.at, reactions, fromRandom: true,
      });
      ids.add(m.id);
    }
    for (const m of messages) {
      const row = db.messages.find((x) => x.id === m.id && x.threadId === th.id);
      if (row && m.replyTo && db.messages.some((x) => x.id === m.replyTo && x.threadId === th.id)) row.replyTo = m.replyTo;
    }
    if (!ids.has(rec.id)) {
      db.messages.push({ id: rec.id, threadId: th.id, senderId: null, kind: "system", body: "kept", replyTo: null, at: Date.now(), reactions: {}, fromRandom: false });
    }
    save(db);
    return th.id;
  },

  async listThreads(userId) {
    const db = load();
    const out: ThreadSummary[] = [];
    for (const me of db.members.filter((m) => m.userId === userId)) {
      const mem = membership(db, userId, me.threadId);
      const partner = mem && db.profiles.find((p) => p.id === mem.other.userId);
      if (!mem || !partner) continue;
      const msgs = db.messages.filter((m) => m.threadId === me.threadId);
      const last = msgs.reduce<DmMessage | null>((a, m) => (!a || m.at > a.at ? m : a), null);
      out.push({
        threadId: me.threadId,
        partner: {
          id: partner.id, username: partner.username, avatar_emoji: partner.avatar_emoji, avatar_color: partner.avatar_color,
          country: partner.country, hide_online: partner.hide_online,
        },
        last: last ? { kind: last.kind, body: last.body, senderId: last.senderId, at: last.at } : null,
        unread: msgs.filter((m) => m.senderId && m.senderId !== userId && m.at > (me.lastReadAt ?? -Infinity)).length,
        pinned: me.pinned, archived: me.archived, muted: me.muted, keptAt: mem.conn.createdAt,
      });
    }
    return out.sort((a, b) => Number(b.pinned) - Number(a.pinned) || (b.last?.at ?? b.keptAt) - (a.last?.at ?? a.keptAt));
  },

  async getThread(userId, threadId) {
    const db = load();
    const mem = membership(db, userId, threadId);
    const p = mem && db.profiles.find((x) => x.id === mem.other.userId);
    if (!mem || !p) return null;
    const { id, username, avatar_emoji, avatar_color, bio, country, interests, languages, hide_online } = p;
    return {
      threadId, partner: { id, username, avatar_emoji, avatar_color, bio, country, interests, languages, hide_online },
      pinned: mem.me.pinned, archived: mem.me.archived, muted: mem.me.muted, partnerLastReadAt: mem.other.lastReadAt,
    };
  },

  async listMessages(userId, threadId, before, limit) {
    const db = load();
    if (!membership(db, userId, threadId)) return [];
    return db.messages
      .filter((m) => m.threadId === threadId && (before === null || m.at < before))
      .sort((a, b) => a.at - b.at)
      .slice(-limit);
  },

  async sendDm(userId, threadId, m) {
    const db = load();
    if (!membership(db, userId, threadId)) return null;
    if (db.messages.some((x) => x.id === m.id)) return db.messages.find((x) => x.id === m.id)!;
    const msg: DmMessage = {
      id: m.id, threadId, senderId: userId, kind: "text", body: m.body, replyTo: m.replyTo, at: Date.now(),
      reactions: {}, fromRandom: false,
    };
    db.messages.push(msg);
    save(db);
    return msg;
  },

  async reactDm(userId, threadId, messageId, emoji) {
    const db = load();
    const msg = membership(db, userId, threadId) && db.messages.find((m) => m.id === messageId && m.threadId === threadId);
    if (!msg) return false;
    if (emoji) msg.reactions[userId] = emoji;
    else delete msg.reactions[userId];
    save(db);
    return true;
  },

  async markRead(userId, threadId) {
    const db = load();
    const mem = membership(db, userId, threadId);
    if (!mem) return null;
    mem.me.lastReadAt = Date.now();
    save(db);
    return mem.me.lastReadAt;
  },

  async setThreadFlags(userId, threadId, flags) {
    const db = load();
    const mem = membership(db, userId, threadId);
    if (!mem) return false;
    Object.assign(mem.me, flags);
    save(db);
    return true;
  },

  async removeConnection(userId, threadId) {
    const db = load();
    const mem = membership(db, userId, threadId);
    if (!mem) return null;
    mem.conn.status = "removed";
    save(db);
    return mem.other.userId;
  },
};
