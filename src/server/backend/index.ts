import "server-only";
import { cache } from "react";
import { isDemoMode } from "../env";
import { demoBackend } from "./demo";
import { supabaseBackend } from "./supabase";
import type { Backend } from "./types";

export function backend(): Backend {
  return isDemoMode() ? demoBackend : supabaseBackend;
}

const lastTouched = new Map<string, number>();
const TOUCH_EVERY_MS = 5 * 60_000;

/** Records "last seen" for the admin dashboard, at most every 5 minutes per user (per server instance). */
export function noteActivity(userId: string) {
  const now = Date.now();
  if (now - (lastTouched.get(userId) ?? 0) < TOUCH_EVERY_MS) return;
  lastTouched.set(userId, now);
  void backend().touchLastSeen(userId).catch(() => {});
}

function bootstrapAdmins() {
  return new Set((process.env.FOUNDYOU_ADMIN_USERNAMES ?? "").split(",").map((u) => u.trim().toLowerCase()).filter(Boolean));
}

/** Per-request cached: current user + profile. */
export const getViewer = cache(async () => {
  const b = backend();
  const user = await b.getSessionUser();
  if (!user) return { user: null, profile: null } as const;
  let profile = await b.getProfile(user.id);
  // First-time admin setup: usernames listed in FOUNDYOU_ADMIN_USERNAMES are promoted automatically.
  if (profile && profile.role !== "admin" && bootstrapAdmins().has(profile.username)) {
    await b.makeAdmin(user.id);
    profile = { ...profile, role: "admin" };
  }
  if (profile) noteActivity(user.id);
  return { user, profile } as const;
});

export type { Backend, Profile, PrivateProfile } from "./types";
