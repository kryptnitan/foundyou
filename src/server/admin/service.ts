import "server-only";
import { z } from "zod";
import { backend, type Profile } from "../backend";
import { ApiError, forceEnd } from "../chat/service";
import { CHAT_STALE_MS, matchStore } from "../match";
import { publish } from "../realtime/publish";
import { rateLimit } from "../ratelimit";

/** Admin dashboard API. Every action requires viewer.role === "admin" (checked in the route). */

export async function overview(_admin: Profile, input: unknown) {
  const { tz } = z.object({ tz: z.string().max(64).optional() }).parse(input);
  const zone = tz && Intl.supportedValuesOf("timeZone").includes(tz) ? tz : "Africa/Lagos";
  return backend().adminOverview(zone);
}

export async function live() {
  const now = Date.now();
  return { ...(await (await matchStore()).liveStats(now, CHAT_STALE_MS)), at: now };
}

export async function users(_admin: Profile, input: unknown) {
  const { q, status, page } = z
    .object({
      q: z.string().max(40).optional(),
      status: z.enum(["all", "active", "suspended", "banned", "admin"]).optional(),
      page: z.number().int().min(0).max(10_000).optional(),
    })
    .parse(input);
  const size = 25;
  const res = await backend().adminUsers((q ?? "").trim().toLowerCase().replace(/^@/, ""), status ?? "all", size, (page ?? 0) * size);
  const store = await matchStore();
  const now = Date.now();
  const withLive = await Promise.all(
    res.users.map(async (u) => {
      const seen = await store.lastSeen(u.id);
      return { ...u, online: seen !== null && now - seen <= CHAT_STALE_MS };
    }),
  );
  return { users: withLive, total: res.total, pageSize: size };
}

export async function setStatus(admin: Profile, input: unknown) {
  const { userId, status, note } = z
    .object({ userId: z.uuid(), status: z.enum(["active", "suspended", "banned"]), note: z.string().max(500).optional() })
    .parse(input);
  if (!(await rateLimit("admin_status", admin.id, 60, "1 m"))) throw new ApiError(429, "tooMany");
  if (userId === admin.id) throw new ApiError(400, "cannotChangeSelf");
  const res = await backend().adminSetStatus(admin.id, userId, status, note ?? null);
  if (!res.ok) throw new ApiError(400, "failed");
  if (status !== "active") {
    await forceEnd(userId); // out of the queue, current chat ended
    await publish([userId], { type: "account", status });
  }
  return { ok: true };
}

export async function actions() {
  return { actions: await backend().adminRecentActions(30) };
}

export async function flags() {
  return { flags: await backend().listFlags() };
}

export async function setFlag(admin: Profile, input: unknown) {
  const { key, enabled } = z.object({ key: z.string().regex(/^[a-z_]{2,40}$/), enabled: z.boolean() }).parse(input);
  if (!(await rateLimit("admin_flag", admin.id, 60, "1 m"))) throw new ApiError(429, "tooMany");
  await backend().setFlag(key, enabled);
  return { ok: true };
}
