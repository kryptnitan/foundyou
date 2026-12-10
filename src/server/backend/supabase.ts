import "server-only";
import { randomUUID } from "node:crypto";
import type { PostgrestError } from "@supabase/supabase-js";
import { supabaseAdmin, supabaseServer } from "../supabase/server";
import type { Backend, PrivateProfile, Profile, PublicProfile, Result } from "./types";

const PROFILE_COLUMNS =
  "id, username, avatar_emoji, avatar_color, bio, country, interests, languages, hide_online, last_mode, role, status, username_changed_at, created_at";

/** Accounts created without an email get an internal, never-mailed address. */
function syntheticEmail() {
  const domain = process.env.SYNTHETIC_EMAIL_DOMAIN || "accounts.foundyou.invalid";
  return `u-${randomUUID()}@${domain}`;
}

/** Map Postgres/trigger errors (see migrations) to form error codes. */
function mapDbError(e: PostgrestError | null): Result {
  if (!e) return { ok: true, data: undefined };
  const m = `${e.message} ${e.details ?? ""}`;
  if (m.includes("USERNAME_COOLDOWN")) return { ok: false, error: "usernameCooldown" };
  if (m.includes("USERNAME_RESERVED")) return { ok: false, error: "usernameReserved" };
  if (m.includes("UNDERAGE")) return { ok: false, error: "underage" };
  if (m.includes("DOB_INVALID")) return { ok: false, error: "dobInvalid" };
  if (e.code === "23505" && m.includes("username")) return { ok: false, error: "usernameTaken" };
  if (m.includes("username_format")) return { ok: false, error: "usernameInvalid" };
  console.error("[db] error", e.code);
  return { ok: false, error: "generic" };
}

async function insertProfileRows(userId: string, username: string, dob: string): Promise<Result> {
  const admin = supabaseAdmin();
  const p = await admin.from("profiles").insert({ id: userId, username });
  if (p.error) return mapDbError(p.error);
  const pp = await admin.from("profile_private").insert({ user_id: userId, dob });
  if (pp.error) {
    await admin.from("profiles").delete().eq("id", userId);
    return mapDbError(pp.error);
  }
  return { ok: true, data: undefined };
}

export const supabaseBackend: Backend = {
  kind: "supabase",

  async getSessionUser() {
    const sb = await supabaseServer();
    const { data } = await sb.auth.getUser();
    return data.user ? { id: data.user.id } : null;
  },

  async signUp({ username, password, email, dob }) {
    const admin = supabaseAdmin();
    // Cheap pre-check for a friendlier error (the unique index is the real guard).
    const taken = await admin.from("profiles").select("id").eq("username", username).maybeSingle();
    if (taken.data) return { ok: false, error: "usernameTaken" };

    const authEmail = email ?? syntheticEmail();
    const created = await admin.auth.admin.createUser({ email: authEmail, password, email_confirm: true });
    if (created.error || !created.data.user) {
      const msg = created.error?.message?.toLowerCase() ?? "";
      if (msg.includes("already") && email) return { ok: false, error: "emailTaken" };
      if (msg.includes("password")) return { ok: false, error: "passwordShort" };
      console.error("[auth] createUser failed", created.error?.status);
      return { ok: false, error: "generic" };
    }
    const userId = created.data.user.id;
    const res = await insertProfileRows(userId, username, dob);
    if (!res.ok) {
      await admin.auth.admin.deleteUser(userId);
      return res;
    }
    const sb = await supabaseServer();
    const signed = await sb.auth.signInWithPassword({ email: authEmail, password });
    if (signed.error) return { ok: false, error: "generic" };
    return { ok: true, data: undefined };
  },

  async signIn(identifier, password) {
    let email = identifier.trim().toLowerCase();
    if (!email.includes("@")) {
      const admin = supabaseAdmin();
      const p = await admin.from("profiles").select("id").eq("username", email).maybeSingle();
      if (!p.data) return { ok: false, error: "invalidCredentials" };
      const u = await admin.auth.admin.getUserById(p.data.id);
      if (!u.data.user?.email) return { ok: false, error: "invalidCredentials" };
      email = u.data.user.email;
    }
    const sb = await supabaseServer();
    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error || !data.user) return { ok: false, error: "invalidCredentials" };
    const prof = await sb.from("profiles").select("status").eq("id", data.user.id).maybeSingle();
    if (prof.data && prof.data.status !== "active") {
      await sb.auth.signOut();
      return { ok: false, error: "suspended" };
    }
    return { ok: true, data: undefined };
  },

  async signOut() {
    const sb = await supabaseServer();
    await sb.auth.signOut();
  },

  async createProfile(userId, { username, dob }) {
    return insertProfileRows(userId, username, dob);
  },

  async getProfile(userId) {
    const sb = await supabaseServer();
    const { data } = await sb.from("profiles").select(PROFILE_COLUMNS).eq("id", userId).maybeSingle();
    return (data as Profile | null) ?? null;
  },

  async getPrivate(userId) {
    const sb = await supabaseServer();
    const { data } = await sb
      .from("profile_private")
      .select("user_id, dob, gender, seeking, age_min, age_max")
      .eq("user_id", userId)
      .maybeSingle();
    return (data as PrivateProfile | null) ?? null;
  },

  async updateProfile(userId, input) {
    const sb = await supabaseServer();
    const { error } = await sb.from("profiles").update(input).eq("id", userId);
    return mapDbError(error);
  },

  async changeUsername(userId, username) {
    const sb = await supabaseServer();
    const { error } = await sb.from("profiles").update({ username }).eq("id", userId);
    return mapDbError(error);
  },

  async updateDatingPrefs(userId, input) {
    const sb = await supabaseServer();
    const { error } = await sb.from("profile_private").update(input).eq("user_id", userId);
    return mapDbError(error);
  },

  async setLastMode(userId, mode) {
    const sb = await supabaseServer();
    const { error } = await sb.from("profiles").update({ last_mode: mode }).eq("id", userId);
    return mapDbError(error);
  },

  async googleSignInUrl(redirectTo) {
    if (process.env.NEXT_PUBLIC_GOOGLE_AUTH_ENABLED !== "1") return null;
    const sb = await supabaseServer();
    const { data, error } = await sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo } });
    return error ? null : data.url;
  },

  async getPublicProfile(userId) {
    // Service role is safe here: callers verify the match first, and only public columns are read.
    const { data } = await supabaseAdmin()
      .from("profiles")
      .select("id, username, avatar_emoji, avatar_color, bio, country, interests, languages")
      .eq("id", userId)
      .maybeSingle();
    return (data as PublicProfile | null) ?? null;
  },

  async recordSessionStart(s) {
    const { error } = await supabaseAdmin().from("match_sessions").insert({
      id: s.id, mode: s.mode, user_a: s.a, user_b: s.b, started_at: new Date(s.startedAt).toISOString(),
    });
    if (error) console.error("[db] match_sessions insert", error.code);
  },

  async recordSessionEnd(id, endedBy, reason) {
    const { error } = await supabaseAdmin()
      .from("match_sessions")
      .update({ ended_at: new Date().toISOString(), ended_by: endedBy, end_reason: reason })
      .eq("id", id)
      .is("ended_at", null);
    if (error) console.error("[db] match_sessions end", error.code);
  },
};
