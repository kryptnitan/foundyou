import "server-only";
import { cache } from "react";
import { isDemoMode } from "../env";
import { demoBackend } from "./demo";
import { supabaseBackend } from "./supabase";
import type { Backend } from "./types";

export function backend(): Backend {
  return isDemoMode() ? demoBackend : supabaseBackend;
}

/** Per-request cached: current user + profile. */
export const getViewer = cache(async () => {
  const b = backend();
  const user = await b.getSessionUser();
  if (!user) return { user: null, profile: null } as const;
  const profile = await b.getProfile(user.id);
  return { user, profile } as const;
});

export type { Backend, Profile, PrivateProfile } from "./types";
