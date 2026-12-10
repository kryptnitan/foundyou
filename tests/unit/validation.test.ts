import { describe, expect, it } from "vitest";
import {
  ageOn, datingPrefsSchema, dobSchema, isValidDateString, loginSchema, profileSchema, signupSchema,
  usernameChangeAvailableAt, usernameSchema,
} from "@/lib/validation";

const today = new Date(Date.UTC(2026, 11, 10)); // 2026-12-10

describe("age gate", () => {
  it("counts whole years and respects birthdays", () => {
    expect(ageOn("2008-12-10", today)).toBe(18); // 18th birthday today
    expect(ageOn("2008-12-11", today)).toBe(17); // tomorrow
    expect(ageOn("2000-02-29", today)).toBe(26);
  });
  it("rejects invalid calendar dates", () => {
    expect(isValidDateString("2001-02-29")).toBe(false);
    expect(isValidDateString("1899-12-31")).toBe(false);
    expect(isValidDateString("12/10/2000")).toBe(false);
    expect(isValidDateString("2000-02-29")).toBe(true);
  });
  it("rejects under-18 and future dates", () => {
    const thisYear = new Date().getUTCFullYear();
    expect(dobSchema.safeParse(`${thisYear - 17}-01-01`).error?.issues[0].message).toBe("underage");
    expect(dobSchema.safeParse(`${thisYear + 1}-01-01`).success).toBe(false);
    expect(dobSchema.safeParse("1990-06-15").success).toBe(true);
  });
});

describe("username", () => {
  it("normalizes to lowercase", () => {
    expect(usernameSchema.parse("  Well_99 ")).toBe("well_99");
  });
  it("rejects bad formats and reserved names", () => {
    expect(usernameSchema.safeParse("ab").success).toBe(false);
    expect(usernameSchema.safeParse("has space").success).toBe(false);
    expect(usernameSchema.safeParse("émile").success).toBe(false);
    expect(usernameSchema.safeParse("a".repeat(21)).success).toBe(false);
    expect(usernameSchema.safeParse("Admin").error?.issues[0].message).toBe("usernameReserved");
  });
  it("enforces the 30-day change cooldown", () => {
    const now = new Date("2026-12-10T12:00:00Z");
    expect(usernameChangeAvailableAt(null, now)).toBeNull();
    expect(usernameChangeAvailableAt("2026-12-01T12:00:00Z", now)?.toISOString()).toBe("2026-12-31T12:00:00.000Z");
    expect(usernameChangeAvailableAt("2026-11-01T12:00:00Z", now)).toBeNull();
  });
});

describe("signup", () => {
  const base = { username: "well", password: "supersecret", email: "", dob: "1995-04-04", agree: "on" };
  it("accepts a valid signup without email", () => {
    const r = signupSchema.parse(base);
    expect(r.email).toBeUndefined();
  });
  it("requires consent", () => {
    expect(signupSchema.safeParse({ ...base, agree: undefined }).error?.issues[0].message).toBe("mustAgree");
  });
  it("requires an 8+ char password", () => {
    expect(signupSchema.safeParse({ ...base, password: "short" }).success).toBe(false);
  });
  it("validates optional email", () => {
    expect(signupSchema.safeParse({ ...base, email: "nope" }).success).toBe(false);
    expect(signupSchema.parse({ ...base, email: " Me@Example.com " }).email).toBe("me@example.com");
  });
  it("login needs both fields", () => {
    expect(loginSchema.safeParse({ identifier: "", password: "x" }).success).toBe(false);
  });
});

describe("profile", () => {
  const base = {
    avatar_emoji: "🦊", avatar_color: "rose", bio: " hi ", country: "ng",
    interests: "music,gaming,music", languages: "en,yo", hide_online: "on",
  };
  it("parses form data and dedupes", () => {
    const r = profileSchema.parse(base);
    expect(r).toMatchObject({ bio: "hi", country: "NG", interests: ["music", "gaming"], languages: ["en", "yo"], hide_online: true });
  });
  it("allows clearing country and lists", () => {
    const r = profileSchema.parse({ ...base, country: "", interests: "", languages: "", hide_online: undefined });
    expect(r).toMatchObject({ country: null, interests: [], languages: [], hide_online: false });
  });
  it("rejects unknown values and over-limit lists", () => {
    expect(profileSchema.safeParse({ ...base, avatar_emoji: "💩" }).success).toBe(false);
    expect(profileSchema.safeParse({ ...base, interests: "hacking" }).success).toBe(false);
    expect(profileSchema.safeParse({ ...base, languages: "en,fr,es,pt,ar,hi" }).success).toBe(false);
    expect(profileSchema.safeParse({ ...base, bio: "x".repeat(161) }).success).toBe(false);
  });
  it("dating prefs keep a sane age range", () => {
    expect(datingPrefsSchema.safeParse({ gender: "woman", seeking: "man", age_min: "25", age_max: "35" }).success).toBe(true);
    expect(datingPrefsSchema.safeParse({ gender: "woman", seeking: "", age_min: "17", age_max: "35" }).success).toBe(false);
    expect(datingPrefsSchema.safeParse({ gender: "woman", seeking: "", age_min: "40", age_max: "30" }).success).toBe(false);
  });
});
