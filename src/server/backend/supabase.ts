import "server-only";
import { randomUUID } from "node:crypto";
import type { PostgrestError } from "@supabase/supabase-js";
import { supabaseAdmin, supabaseServer } from "../supabase/server";
import type {
  Backend, DmMessage, DmPartner, PrivateProfile, Profile, PublicProfile, Result, ThreadDetail, ThreadSummary,
} from "./types";
import type { AdminAction, AdminOverview, AdminUser, FeatureFlag } from "@/lib/admin-types";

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

  // ── Keep + DMs. Reads/writes run as the user (RLS); keepSession uses the service role on purpose.

  async keepSession(rec, messages) {
    const { data, error } = await supabaseAdmin().rpc("keep_session", {
      p_session: rec.id, p_a: rec.a, p_b: rec.b, p_mode: rec.mode, p_messages: messages,
    });
    if (error || !data) throw new Error(`keep_session failed: ${error?.code}`);
    return data as string;
  },

  async listThreads() {
    const sb = await supabaseServer();
    const { data, error } = await sb.rpc("list_threads");
    if (error) {
      console.error("[db] list_threads", error.code);
      return [];
    }
    return (data as ListRow[]).map(toSummary);
  },

  async getThread(userId, threadId) {
    const sb = await supabaseServer();
    const { data: members } = await sb
      .from("thread_members")
      .select("user_id, pinned, archived, muted, last_read_at")
      .eq("thread_id", threadId);
    const me = members?.find((m) => m.user_id === userId);
    const other = members?.find((m) => m.user_id !== userId);
    if (!me || !other) return null;
    const { data: partner } = await sb
      .from("profiles")
      .select("id, username, avatar_emoji, avatar_color, bio, country, interests, languages, hide_online")
      .eq("id", other.user_id)
      .maybeSingle();
    if (!partner) return null;
    return {
      threadId, partner: partner as DmPartner, pinned: me.pinned, archived: me.archived, muted: me.muted,
      partnerLastReadAt: other.last_read_at ? Date.parse(other.last_read_at) : null,
    } satisfies ThreadDetail;
  },

  async listMessages(_userId, threadId, before, limit) {
    const sb = await supabaseServer();
    let q = sb
      .from("messages")
      .select("id, thread_id, sender_id, kind, body, reply_to_id, created_at, from_random_chat")
      .eq("thread_id", threadId)
      .is("deleted_at", null)
      .order("created_at", { ascending: false })
      .limit(limit);
    if (before) q = q.lt("created_at", new Date(before).toISOString());
    const { data } = await q;
    const rows = (data ?? []) as MsgRow[];
    const reactions = await loadReactions(rows.map((r) => r.id));
    return rows.reverse().map((r) => toDm(r, reactions.get(r.id)));
  },

  async sendDm(_userId, threadId, m) {
    const sb = await supabaseServer();
    const { data, error } = await sb
      .from("messages")
      .insert({ id: m.id, thread_id: threadId, sender_id: _userId, body: m.body, reply_to_id: m.replyTo })
      .select("id, thread_id, sender_id, kind, body, reply_to_id, created_at, from_random_chat")
      .single();
    if (error || !data) return null; // RLS: not a member / removed / blocked
    return toDm(data as MsgRow, undefined);
  },

  async reactDm(userId, _threadId, messageId, emoji) {
    const sb = await supabaseServer();
    const del = await sb.from("message_reactions").delete().eq("message_id", messageId).eq("user_id", userId);
    if (del.error) return false;
    if (!emoji) return true;
    const { error } = await sb.from("message_reactions").insert({ message_id: messageId, user_id: userId, emoji });
    return !error;
  },

  async markRead(userId, threadId) {
    const sb = await supabaseServer();
    const at = new Date().toISOString();
    const { data } = await sb
      .from("thread_members")
      .update({ last_read_at: at })
      .eq("thread_id", threadId)
      .eq("user_id", userId)
      .select("thread_id");
    return data?.length ? Date.parse(at) : null;
  },

  async setThreadFlags(userId, threadId, flags) {
    const sb = await supabaseServer();
    const { data } = await sb
      .from("thread_members")
      .update(flags)
      .eq("thread_id", threadId)
      .eq("user_id", userId)
      .select("thread_id");
    return !!data?.length;
  },

  async removeConnection(_userId, threadId) {
    const sb = await supabaseServer();
    const { data, error } = await sb.rpc("remove_connection", { p_thread: threadId });
    return error ? null : (data as string);
  },

  // ── Admin: service role, after the caller verified the viewer is an admin.
  async touchLastSeen(userId) {
    await supabaseAdmin().from("profiles").update({ last_seen_at: new Date().toISOString() }).eq("id", userId);
  },

  async makeAdmin(userId) {
    await supabaseAdmin().from("profiles").update({ role: "admin" }).eq("id", userId);
  },

  async adminOverview(tz) {
    const { data, error } = await supabaseAdmin().rpc("admin_overview", { p_tz: tz });
    if (error) throw new Error(`admin_overview: ${error.code}`);
    return data as AdminOverview;
  },

  async adminUsers(q, status, limit, offset) {
    const { data, error } = await supabaseAdmin().rpc("admin_users", { p_q: q, p_status: status, p_limit: limit, p_offset: offset });
    if (error) throw new Error(`admin_users: ${error.code}`);
    const rows = (data ?? []) as (AdminUser & { total: number })[];
    return { users: rows.map(({ total: _t, ...u }) => (void _t, u)), total: rows[0]?.total ?? 0 };
  },

  async adminSetStatus(actorId, userId, status, note) {
    const { error } = await supabaseAdmin().rpc("admin_set_status", { p_actor: actorId, p_user: userId, p_status: status, p_note: note });
    return error ? { ok: false, error: "generic" } : { ok: true, data: undefined };
  },

  async adminRecentActions(limit) {
    const { data } = await supabaseAdmin().rpc("admin_recent_actions", { p_limit: limit });
    return (data ?? []) as AdminAction[];
  },

  async listFlags() {
    const { data } = await supabaseAdmin().from("feature_flags").select("key, enabled").order("key");
    return (data ?? []) as FeatureFlag[];
  },

  async setFlag(key, enabled) {
    await supabaseAdmin().from("feature_flags").update({ enabled, updated_at: new Date().toISOString() }).eq("key", key);
  },
};

type ListRow = {
  thread_id: string; partner_id: string; username: string; avatar_emoji: string; avatar_color: string;
  country: string | null; hide_online: boolean; last_kind: DmMessage["kind"] | null; last_body: string | null;
  last_sender: string | null; last_at: string; unread: number; pinned: boolean; archived: boolean; muted: boolean;
  kept_at: string;
};
type MsgRow = {
  id: string; thread_id: string; sender_id: string | null; kind: DmMessage["kind"]; body: string | null;
  reply_to_id: string | null; created_at: string; from_random_chat: boolean;
};

function toSummary(r: ListRow): ThreadSummary {
  return {
    threadId: r.thread_id,
    partner: {
      id: r.partner_id, username: r.username, avatar_emoji: r.avatar_emoji,
      avatar_color: r.avatar_color as ThreadSummary["partner"]["avatar_color"], country: r.country, hide_online: r.hide_online,
    },
    last: r.last_kind ? { kind: r.last_kind, body: r.last_body, senderId: r.last_sender, at: Date.parse(r.last_at) } : null,
    unread: r.unread, pinned: r.pinned, archived: r.archived, muted: r.muted, keptAt: Date.parse(r.kept_at),
  };
}

function toDm(r: MsgRow, reactions: Record<string, string> | undefined): DmMessage {
  return {
    id: r.id, threadId: r.thread_id, senderId: r.sender_id, kind: r.kind, body: r.body, replyTo: r.reply_to_id,
    at: Date.parse(r.created_at), reactions: reactions ?? {}, fromRandom: r.from_random_chat,
  };
}

async function loadReactions(ids: string[]) {
  const map = new Map<string, Record<string, string>>();
  if (!ids.length) return map;
  const sb = await supabaseServer();
  const { data } = await sb.from("message_reactions").select("message_id, user_id, emoji").in("message_id", ids);
  for (const r of data ?? []) map.set(r.message_id, { ...(map.get(r.message_id) ?? {}), [r.user_id]: r.emoji });
  return map;
}
