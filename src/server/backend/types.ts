import type { AvatarColor, Gender, Mode } from "@/lib/constants";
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
}
