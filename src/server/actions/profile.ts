"use server";

import { revalidatePath } from "next/cache";
import { getLocale } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { datingPrefsSchema, firstError, modeSchema, profileSchema, usernameSchema } from "@/lib/validation";
import { backend, getViewer } from "../backend";
import { rateLimit } from "../ratelimit";
import type { FormState } from "./auth";

async function requireViewer() {
  const { user, profile } = await getViewer();
  if (!user || !profile) redirect({ href: "/login", locale: await getLocale() });
  return { user: user!, profile: profile! };
}

export async function saveProfileAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const { user, profile } = await requireViewer();
  if (!(await rateLimit("profile", user.id, 30, "10 m"))) return { error: "tooMany" };

  const parsed = profileSchema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return { error: "generic" };

  const b = backend();
  const rawUsername = fd.get("username");
  if (typeof rawUsername === "string" && rawUsername.trim() && rawUsername.trim().toLowerCase() !== profile.username) {
    const u = usernameSchema.safeParse(rawUsername);
    if (!u.success) return { error: firstError(u.error) };
    const r = await b.changeUsername(user.id, u.data);
    if (!r.ok) return { error: r.error };
  }

  const res = await b.updateProfile(user.id, parsed.data);
  if (!res.ok) return { error: res.error };

  revalidatePath("/", "layout");
  if (fd.get("next") === "match") redirect({ href: "/match", locale: await getLocale() });
  return { ok: true };
}

export async function saveDatingPrefsAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const { user } = await requireViewer();
  const parsed = datingPrefsSchema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return { error: "generic" };
  const res = await backend().updateDatingPrefs(user.id, parsed.data);
  return res.ok ? { ok: true } : { error: res.error };
}

export async function setModeAction(mode: string) {
  const { user } = await requireViewer();
  const parsed = modeSchema.safeParse(mode);
  if (!parsed.success) return { ok: false };
  await backend().setLastMode(user.id, parsed.data);
  return { ok: true };
}
