import type { AvatarColor, Gender, Mode } from "@/lib/constants";
import type { ChatMsg, SessionRec } from "../match/types";
import type { AdminAction, AdminOverview, AdminUser, FeatureFlag } from "@/lib/admin-types";
import type { DatingPrefsInput, FormErrorCode, ProfileInput, SignupInput } from "@/lib/validation";

export type Profile = {
  id: string;
  username: string;
  avatar_emoji: string;
  avatar_color: AvatarColor;
  bio: string;
  country: string | null;
  interests: string[];
  languages: string[];
  hide_online: boolean;
  last_mode: Mode;
  role: "user" | "admin";
  status: "active" | "suspended" | "banned";
  username_changed_at: string | null;
  created_at: string;
};

export type PrivateProfile = {
  user_id: string;
  dob: string;
  gender: Gender;
  seeking: Gender[];
  age_min: number;
  age_max: number;
};

export type SessionUser = { id: string };

/** What a chat partner may see. Never includes DOB, gender, dating prefs or status. */
export type PublicProfile = Pick<
  Profile, "id" | "username" | "avatar_emoji" | "avatar_color" | "bio" | "country" | "interests" | "languages"
>;

export type DmPartner = PublicProfile & { hide_online: boolean };

export type ThreadSummary = {
  threadId: string;
  partner: Pick<DmPartner, "id" | "username" | "avatar_emoji" | "avatar_color" | "country" | "hide_online">;
  last: { kind: DmMessage["kind"]; body: string | null; senderId: string | null; at: number } | null;
  unread: number;
  pinned: boolean;
  archived: boolean;
  muted: boolean;
  keptAt: number;
};

export type DmMessage = {
  id: string;
  threadId: string;
  /** null for system messages ("kept" marker) */
  senderId: string | null;
  kind: "text" | "image" | "voice" | "system";
  /** text, or for system messages: "kept" | "ib:<mode>:<n>" (icebreaker, rendered per viewer's language) */
  body: string | null;
  replyTo: string | null;
  at: number;
  reactions: Record<string, string>;
  fromRandom: boolean;
};

export type ThreadDetail = {
  threadId: string;
  partner: DmPartner;
  pinned: boolean;
  archived: boolean;
  muted: boolean;
  partnerLastReadAt: number | null;
};

export type ThreadFlags = Partial<Pick<ThreadDetail, "pinned" | "archived" | "muted">>;

export type Result<T = void> = { ok: true; data: T } | { ok: false; error: FormErrorCode | "usernameCooldown" };

/** Everything the app needs from auth + profile storage. Two implementations: Supabase and Demo. */
export interface Backend {
  readonly kind: "supabase" | "demo";
  getSessionUser(): Promise<SessionUser | null>;
  signUp(input: SignupInput): Promise<Result>;
  signIn(identifier: string, password: string): Promise<Result>;
  signOut(): Promise<void>;
  /** For OAuth users who have an auth account but no profile yet. */
  createProfile(userId: string, input: { username: string; dob: string }): Promise<Result>;
  getProfile(userId: string): Promise<Profile | null>;
  getPrivate(userId: string): Promise<PrivateProfile | null>;
  updateProfile(userId: string, input: ProfileInput): Promise<Result>;
  changeUsername(userId: string, username: string): Promise<Result>;
  updateDatingPrefs(userId: string, input: DatingPrefsInput): Promise<Result>;
  setLastMode(userId: string, mode: Mode): Promise<Result>;
  googleSignInUrl(redirectTo: string): Promise<string | null>;
  /** Partner card in a chat. Callers must have verified the viewer is in a session with `userId`. */
  getPublicProfile(userId: string): Promise<PublicProfile | null>;
  recordSessionStart(s: { id: string; mode: Mode; a: string; b: string; startedAt: number }): Promise<void>;
  recordSessionEnd(id: string, endedBy: string | null, reason: "skipped" | "left" | "disconnected"): Promise<void>;

  // ── Keep + DMs (M3)
  /** Atomically copy a mutually-kept chat into permanent storage. Idempotent. Returns the thread id. */
  keepSession(rec: SessionRec, messages: ChatMsg[]): Promise<string>;
  listThreads(userId: string): Promise<ThreadSummary[]>;
  getThread(userId: string, threadId: string): Promise<ThreadDetail | null>;
  /** Newest-first page, returned oldest-first. */
  listMessages(userId: string, threadId: string, before: number | null, limit: number): Promise<DmMessage[]>;
  /** null = not allowed (not a member, connection removed, or blocked). */
  sendDm(userId: string, threadId: string, m: { id: string; body: string; replyTo: string | null }): Promise<DmMessage | null>;
  reactDm(userId: string, threadId: string, messageId: string, emoji: string | null): Promise<boolean>;
  markRead(userId: string, threadId: string): Promise<number | null>;
  setThreadFlags(userId: string, threadId: string, flags: ThreadFlags): Promise<boolean>;
  /** Returns the partner's id, or null if not allowed. */
  removeConnection(userId: string, threadId: string): Promise<string | null>;

  // ── Admin (M4). Callers MUST check the viewer is an admin first.
  touchLastSeen(userId: string): Promise<void>;
  /** Promote to admin (used for the FOUNDYOU_ADMIN_USERNAMES bootstrap). */
  makeAdmin(userId: string): Promise<void>;
  adminOverview(tz: string): Promise<AdminOverview>;
  adminUsers(q: string, status: string, limit: number, offset: number): Promise<{ users: AdminUser[]; total: number }>;
  adminSetStatus(actorId: string, userId: string, status: Profile["status"], note: string | null): Promise<Result>;
  adminRecentActions(limit: number): Promise<AdminAction[]>;
  listFlags(): Promise<FeatureFlag[]>;
  setFlag(key: string, enabled: boolean): Promise<void>;
}
