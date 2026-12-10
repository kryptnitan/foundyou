import "server-only";
import { createHmac, randomBytes, randomUUID, scryptSync, timingSafeEqual } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { cookies } from "next/headers";
import { RESERVED_USERNAMES } from "@/lib/constants";
import { ageOn, usernameChangeAvailableAt } from "@/lib/validation";
import type { Backend, PrivateProfile, Profile, Result } from "./types";

/**
 * DEMO BACKEND — lets you run and click through FoundYou with zero setup.
 * Stores everything in .data/demo-db.json. Mirrors the database rules
 * (unique/reserved usernames, 18+, 30-day username cooldown). Never used in production.
 */

type DemoUser = { id: string; email?: string; passwordHash: string };
type DemoDb = { users: DemoUser[]; profiles: Profile[]; private: PrivateProfile[] };

const FILE = path.join(process.cwd(), ".data", "demo-db.json");
const COOKIE = "fy_demo_session";
const SECRET = process.env.DEMO_SESSION_SECRET || "foundyou-demo-secret-change-me";

function load(): DemoDb {
  try {
    return JSON.parse(readFileSync(FILE, "utf8")) as DemoDb;
  } catch {
    return { users: [], profiles: [], private: [] };
  }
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
};
