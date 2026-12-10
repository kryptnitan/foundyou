"use server";

import { redirect as nextRedirect } from "next/navigation";
import { getLocale } from "next-intl/server";
import { headers } from "next/headers";
import { redirect } from "@/i18n/navigation";
import { firstError, loginSchema, onboardingAccountSchema, signupSchema } from "@/lib/validation";
import { backend, getViewer } from "../backend";
import { clientIp, rateLimit } from "../ratelimit";

export type FormState = { error?: string; ok?: boolean; values?: Record<string, string> };

function values(fd: FormData, keys: string[]) {
  return Object.fromEntries(keys.map((k) => [k, String(fd.get(k) ?? "")]));
}

export async function signupAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const keep = values(fd, ["username", "email", "dob"]);
  const parsed = signupSchema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return { error: firstError(parsed.error), values: keep };
  if (!(await rateLimit("signup", await clientIp(), 5, "1 h"))) return { error: "tooMany", values: keep };

  const res = await backend().signUp(parsed.data);
  if (!res.ok) return { error: res.error, values: keep };
  redirect({ href: "/onboarding/profile", locale: await getLocale() });
  return {};
}

export async function loginAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const keep = values(fd, ["identifier"]);
  const parsed = loginSchema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return { error: "invalidCredentials", values: keep };
  const ip = await clientIp();
  if (!(await rateLimit("login", `${ip}:${parsed.data.identifier.toLowerCase()}`, 10, "15 m"))) {
    return { error: "tooMany", values: keep };
  }
  const res = await backend().signIn(parsed.data.identifier, parsed.data.password);
  if (!res.ok) return { error: res.error, values: keep };
  redirect({ href: "/match", locale: await getLocale() });
  return {};
}

export async function logoutAction() {
  await backend().signOut();
  redirect({ href: "/", locale: await getLocale() });
}

export async function googleAction() {
  const locale = await getLocale();
  const h = await headers();
  const origin = h.get("origin") || `https://${h.get("host")}`;
  const url = await backend().googleSignInUrl(`${origin}/auth/callback?locale=${locale}`);
  if (url) nextRedirect(url);
  redirect({ href: "/login", locale });
}

/** Google users land here once: pick a username and pass the 18+ gate. */
export async function onboardingAccountAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const locale = await getLocale();
  const { user, profile } = await getViewer();
  if (!user) redirect({ href: "/login", locale });
  if (profile) redirect({ href: "/match", locale });
  const keep = values(fd, ["username", "dob"]);
  const parsed = onboardingAccountSchema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return { error: firstError(parsed.error), values: keep };
  const res = await backend().createProfile(user!.id, parsed.data);
  if (!res.ok) return { error: res.error, values: keep };
  redirect({ href: "/onboarding/profile", locale });
  return {};
}
