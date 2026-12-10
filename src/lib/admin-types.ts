/** Shapes returned by the admin API (shared by server + dashboard). Aggregates only — no message content, no DOBs. */
export type Counted = { key: string; n: number };
export type DayPoint = { day: string; signups: number; chats: number; kept: number; dms: number };

export type AdminOverview = {
  users: { total: number; new_today: number; new_7d: number; new_30d: number; active_24h: number; active_7d: number; suspended: number; banned: number };
  chats: {
    total: number; today: number; d7: number; kept_7d: number; avg_seconds_7d: number;
    by_mode_7d: Record<"friends" | "dating" | "talk", number>;
    end_reasons_7d: Record<"skipped" | "left" | "disconnected" | "kept", number>;
  };
  connections: { kept: number; removed: number };
  dms: { today: number; d7: number; active_threads_7d: number };
  series: DayPoint[];
  countries: Counted[];
  languages: Counted[];
  interests: Counted[];
  modes: Record<"friends" | "dating" | "talk", number>;
  ages: Record<"18-24" | "25-34" | "35-44" | "45+", number>;
  genders: Record<"woman" | "man" | "nonbinary" | "other" | "unspecified", number>;
  profile_completion: { with_interests: number; with_languages: number; with_country: number; with_bio: number };
};

export type LiveStats = { online: number; queued: Record<"friends" | "dating" | "talk", number>; activeChats: number; at: number };

export type AdminUser = {
  id: string; username: string; avatar_emoji: string; avatar_color: string; country: string | null;
  status: "active" | "suspended" | "banned"; role: "user" | "admin"; created_at: string; last_seen_at: string | null;
  last_mode: "friends" | "dating" | "talk"; interests: string[]; languages: string[];
  chats: number; connections: number; dms_sent: number;
};

export type AdminAction = { at: string; action: string; username: string | null; by_username: string | null; note: string | null };
export type FeatureFlag = { key: string; enabled: boolean };
