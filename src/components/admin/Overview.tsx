"use client";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { cn } from "@/lib/cn";
import { LANGUAGE_NAMES } from "@/lib/constants";
import type { AdminAction, AdminOverview, LiveStats } from "@/lib/admin-types";
import { Flag } from "@/components/Flag";
import { BarList, DailyBars, StatTile } from "./Charts";
import { adminApi } from "./api";

const modeColor = (k: string) => ({ friends: "bg-chart-friends", dating: "bg-chart-dating", talk: "bg-chart-talk" })[k] ?? "bg-chart-main";
const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "—");

export function Overview({
  initial, initialLive, initialActions,
}: { initial: AdminOverview; initialLive: LiveStats; initialActions: AdminAction[] }) {
  const t = useTranslations("admin");
  const ti = useTranslations("interests");
  const format = useFormatter();
  const locale = useLocale();
  const [o, setO] = useState(initial);
  const [live, setLive] = useState(initialLive);
  const [actions, setActions] = useState(initialActions);

  // Live panel every 10s; everything else every minute (in the admin's own time zone).
  useEffect(() => {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const refresh = () => {
      void adminApi.call<AdminOverview>("overview", { tz }).then(setO).catch(() => {});
      void adminApi.call<{ actions: AdminAction[] }>("actions").then((r) => setActions(r.actions)).catch(() => {});
    };
    refresh();
    const slow = setInterval(refresh, 60_000);
    const fast = setInterval(() => void adminApi.call<LiveStats>("live").then(setLive).catch(() => {}), 10_000);
    return () => {
      clearInterval(slow);
      clearInterval(fast);
    };
  }, []);

  const region = new Intl.DisplayNames([locale], { type: "region" });
  const dur = (s: number) => (s < 60 ? t("seconds", { n: s }) : t("minutes", { m: Math.floor(s / 60), s: s % 60 }));
  const queued = live.queued.friends + live.queued.dating + live.queued.talk;
  const series = (k: "signups" | "chats" | "kept" | "dms") => o.series.map((p) => ({ day: p.day, n: p[k] }));
  const u = o.users;

  return (
    <div className="flex flex-col gap-8">
      {/* ── live */}
      <section aria-labelledby="live" className="rounded-card bg-espresso p-5 text-cream shadow-lift">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="live" className="flex items-center gap-2 font-display text-lg font-black">
            <span className="relative flex h-3 w-3">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-mint opacity-75" />
              <span className="relative inline-flex h-3 w-3 rounded-full bg-mint" />
            </span>
            {t("liveNow")}
          </h2>
          <span className="text-xs text-cream/70">{t("updated", { time: format.dateTime(new Date(live.at), { timeStyle: "medium" }) })}</span>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
          <LiveNum label={t("online")} value={live.online} />
          <LiveNum label={t("inChats")} value={live.activeChats * 2} sub={t("people", { n: live.activeChats * 2 })} />
          <LiveNum label={t("waiting")} value={queued} />
          <div className="flex flex-col gap-1 text-sm">
            {(["friends", "dating", "talk"] as const).map((m) => (
              <span key={m} className="flex justify-between gap-2">
                <span className="flex items-center gap-1.5"><span className={cn("h-2.5 w-2.5 rounded-full", modeColor(m))} />{t(m)}</span>
                <span className="font-bold tabular-nums">{live.queued[m]}</span>
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* ── growth */}
      <section>
        <h2 className="mb-3 font-display text-xl font-black">{t("growth")}</h2>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatTile label={t("totalUsers")} value={u.total.toLocaleString()} sub={t("newToday", { n: u.new_today })} />
          <StatTile label={t("new7d")} value={u.new_7d.toLocaleString()} sub={`${t("new30d")}: ${u.new_30d}`} />
          <StatTile label={t("active24h")} value={u.active_24h.toLocaleString()} sub={pct(u.active_24h, u.total)} hint={t("activeHint")} />
          <StatTile label={t("active7d")} value={u.active_7d.toLocaleString()} sub={pct(u.active_7d, u.total)} hint={t("activeHint")} />
        </div>
        <div className="mt-3 grid gap-3 lg:grid-cols-2">
          <DailyBars title={t("chartSignups")} points={series("signups")} unitLabel={t("users").toLowerCase()} />
          <DailyBars title={t("chartChats")} points={series("chats")} color="bg-chart-talk" unitLabel="chats" />
        </div>
      </section>

      {/* ── engagement */}
      <section>
        <h2 className="mb-3 font-display text-xl font-black">{t("engagement")}</h2>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatTile label={t("chatsToday")} value={o.chats.today.toLocaleString()} sub={`${t("chats7d")}: ${o.chats.d7}`} />
          <StatTile label={t("keepRate")} value={pct(o.chats.kept_7d, o.chats.d7)} sub={`${o.chats.kept_7d} / ${o.chats.d7}`} hint={t("keepRateHint")} tone="good" />
          <StatTile label={t("avgChat")} value={dur(o.chats.avg_seconds_7d)} sub={t("last7")} />
          <StatTile label={t("connections")} value={o.connections.kept.toLocaleString()} hint={t("connectionsHint")} sub={t("connectionsHint")} />
          <StatTile label={t("dmsToday")} value={o.dms.today.toLocaleString()} sub={`${t("dms7d")}: ${o.dms.d7}`} />
          <StatTile label={t("dms7d")} value={o.dms.d7.toLocaleString()} sub={t("activeThreads", { n: o.dms.active_threads_7d })} />
          <StatTile label={t("suspendedBanned")} value={`${u.suspended} / ${u.banned}`} tone={u.suspended + u.banned ? "warn" : "default"} />
        </div>
        <div className="mt-3 grid gap-3 lg:grid-cols-2">
          <DailyBars title={t("chartKept")} points={series("kept")} color="bg-mint" unitLabel="kept" />
          <DailyBars title={t("chartDms")} points={series("dms")} color="bg-chart-dating" unitLabel="DMs" />
        </div>
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          <BarList
            title={`${t("chatsByMode")} · ${t("last7")}`} empty={t("noData")} colorFor={modeColor}
            rows={(["friends", "dating", "talk"] as const).map((m) => ({ key: m, label: t(m), n: o.chats.by_mode_7d[m] }))}
          />
          <BarList
            title={`${t("howChatsEnd")} · ${t("last7")}`} empty={t("noData")}
            colorFor={(k) => (k === "kept" ? "bg-mint" : "bg-chart-main")}
            rows={(["kept", "skipped", "left", "disconnected"] as const).map((k) => ({ key: k, label: t(k), n: o.chats.end_reasons_7d[k] }))}
          />
        </div>
      </section>

      {/* ── audience */}
      <section>
        <h2 className="mb-3 font-display text-xl font-black">{t("audience")}</h2>
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          <BarList
            title={t("topCountries")} empty={t("noData")} total={u.total}
            rows={o.countries.map((c) => ({ key: c.key, n: c.n, label: <span className="flex items-center gap-1.5"><Flag code={c.key} />{region.of(c.key)}</span> }))}
          />
          <BarList
            title={t("topLanguages")} empty={t("noData")} total={u.total}
            rows={o.languages.map((c) => ({ key: c.key, n: c.n, label: LANGUAGE_NAMES[c.key as keyof typeof LANGUAGE_NAMES] ?? c.key }))}
          />
          <BarList
            title={t("topInterests")} empty={t("noData")} total={u.total}
            rows={o.interests.map((c) => ({ key: c.key, n: c.n, label: ti.has(c.key) ? ti(c.key) : c.key }))}
          />
          <BarList
            title={t("ageGroups")} empty={t("noData")}
            rows={(["18-24", "25-34", "35-44", "45+"] as const).map((k) => ({ key: k, label: k, n: o.ages[k] }))}
          />
          <BarList
            title={t("favouriteMode")} empty={t("noData")} colorFor={modeColor}
            rows={(["friends", "dating", "talk"] as const).map((m) => ({ key: m, label: t(m), n: o.modes[m] }))}
          />
          <BarList
            title={t("profileCompletion")} empty={t("noData")} total={u.total}
            rows={[
              { key: "i", label: t("withInterests"), n: o.profile_completion.with_interests },
              { key: "l", label: t("withLanguages"), n: o.profile_completion.with_languages },
              { key: "c", label: t("withCountry"), n: o.profile_completion.with_country },
              { key: "b", label: t("withBio"), n: o.profile_completion.with_bio },
            ]}
          />
        </div>
        <p className="mt-3 text-xs text-cocoa">🔒 {t("privacyNote")}</p>
      </section>

      {/* ── admin log */}
      <section className="rounded-card bg-surface p-4 shadow-soft">
        <h2 className="font-display text-lg font-black">{t("recentActions")}</h2>
        {actions.length === 0 ? (
          <p className="mt-2 text-sm text-cocoa">{t("noActions")}</p>
        ) : (
          <ul className="mt-2 divide-y divide-sand text-sm">
            {actions.map((a, i) => (
              <li key={i} className="flex flex-wrap items-baseline gap-x-2 py-2">
                <span className="font-bold">{a.action === "unban" ? t("reinstate") : a.action === "suspend" ? t("suspend") : t("ban")}</span>
                <span dir="ltr">@{a.username}</span>
                <span className="text-cocoa">· @{a.by_username} · {format.relativeTime(new Date(a.at))}</span>
                {a.note && <span className="w-full text-cocoa" dir="auto">“{a.note}”</span>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function LiveNum({ label, value, sub }: { label: string; value: number; sub?: string }) {
  return (
    <div>
      <p className="text-sm text-cream/75">{label}</p>
      <p className="font-display text-4xl font-black tabular-nums">{value.toLocaleString()}</p>
      {sub && <p className="text-xs text-cream/60">{sub}</p>}
    </div>
  );
}
