import { z } from "zod";
import {
  AVATAR_COLORS, AVATAR_EMOJIS, GENDERS, INTERESTS, LANGUAGE_CODES, MAX_INTERESTS,
  MAX_LANGUAGES, MIN_AGE, MODES, RESERVED_USERNAMES, USERNAME_COOLDOWN_DAYS,
} from "./constants";

/** Error codes map 1:1 to `auth.errors.*` translation keys. */
export type FormErrorCode =
  | "usernameTaken" | "usernameInvalid" | "usernameReserved" | "passwordShort" | "emailInvalid"
  | "emailTaken" | "dobInvalid" | "underage" | "mustAgree" | "invalidCredentials" | "suspended"
  | "generic";

export function normalizeUsername(raw: string) {
  return raw.trim().toLowerCase();
}

export const usernameSchema = z
  .string()
  .transform(normalizeUsername)
  .refine((u) => /^[a-z0-9_]{3,20}$/.test(u), { message: "usernameInvalid" })
  .refine((u) => !RESERVED_USERNAMES.has(u), { message: "usernameReserved" });

/** Whole years between `dob` and `today` (both YYYY-MM-DD, UTC calendar dates). */
export function ageOn(dob: string, today: Date = new Date()): number {
  const [y, m, d] = dob.split("-").map(Number);
  const ty = today.getUTCFullYear();
  const tm = today.getUTCMonth() + 1;
  const td = today.getUTCDate();
  let age = ty - y;
  if (tm < m || (tm === m && td < d)) age -= 1;
  return age;
}

export function isValidDateString(s: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d && y >= 1900;
}

export const dobSchema = z
  .string()
  .refine(isValidDateString, { message: "dobInvalid" })
  .refine((s) => ageOn(s) >= 0, { message: "dobInvalid" })
  .refine((s) => ageOn(s) >= MIN_AGE, { message: "underage" });

export const passwordSchema = z.string().min(8, { message: "passwordShort" }).max(128, { message: "passwordShort" });

export const optionalEmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .refine((e) => e === "" || z.email().safeParse(e).success, { message: "emailInvalid" })
  .transform((e) => (e === "" ? undefined : e));

const agreeSchema = z.literal("on", { message: "mustAgree" });

export const signupSchema = z.object({
  username: usernameSchema,
  password: passwordSchema,
  email: optionalEmailSchema,
  dob: dobSchema,
  agree: agreeSchema,
});
export type SignupInput = z.output<typeof signupSchema>;

export const loginSchema = z.object({
  identifier: z.string().trim().min(1, { message: "invalidCredentials" }).max(254),
  password: z.string().min(1, { message: "invalidCredentials" }).max(128),
});

export const onboardingAccountSchema = z.object({
  username: usernameSchema,
  dob: dobSchema,
  agree: agreeSchema,
});

const csv = (s: unknown) =>
  typeof s === "string" ? (s === "" ? [] : s.split(",").map((x) => x.trim()).filter(Boolean)) : s;

export const profileSchema = z.object({
  avatar_emoji: z.enum(AVATAR_EMOJIS),
  avatar_color: z.enum(AVATAR_COLORS),
  bio: z.string().trim().max(160),
  country: z
    .string()
    .trim()
    .toUpperCase()
    .refine((c) => c === "" || /^[A-Z]{2}$/.test(c))
    .transform((c) => (c === "" ? null : c)),
  interests: z.preprocess(csv, z.array(z.enum(INTERESTS)).max(MAX_INTERESTS)).transform((a) => [...new Set(a)]),
  languages: z.preprocess(csv, z.array(z.enum(LANGUAGE_CODES)).max(MAX_LANGUAGES)).transform((a) => [...new Set(a)]),
  hide_online: z.preprocess((v) => v === "on" || v === true, z.boolean()),
});
export type ProfileInput = z.output<typeof profileSchema>;

export const datingPrefsSchema = z
  .object({
    gender: z.enum(GENDERS),
    seeking: z.preprocess(csv, z.array(z.enum(GENDERS)).max(GENDERS.length)),
    age_min: z.coerce.number().int().min(18).max(99),
    age_max: z.coerce.number().int().min(18).max(99),
  })
  .refine((v) => v.age_min <= v.age_max);
export type DatingPrefsInput = z.output<typeof datingPrefsSchema>;

export const modeSchema = z.enum(MODES);

/** Returns the date the user may next change their username, or null if allowed now. */
export function usernameChangeAvailableAt(lastChangedAt: string | null, now = new Date()): Date | null {
  if (!lastChangedAt) return null;
  const next = new Date(new Date(lastChangedAt).getTime() + USERNAME_COOLDOWN_DAYS * 86_400_000);
  return next > now ? next : null;
}

/** First Zod issue message as a FormErrorCode. */
export function firstError(err: z.ZodError): FormErrorCode {
  const msg = err.issues[0]?.message as FormErrorCode | undefined;
  const known: FormErrorCode[] = [
    "usernameTaken", "usernameInvalid", "usernameReserved", "passwordShort", "emailInvalid",
    "emailTaken", "dobInvalid", "underage", "mustAgree", "invalidCredentials", "suspended",
  ];
  return msg && known.includes(msg) ? msg : "generic";
}
