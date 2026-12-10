"use client";
import { useFormatter, useTranslations } from "next-intl";
import { useCallback, useMemo, useState } from "react";
import { Avatar } from "@/components/Avatar";
import { btn, input } from "@/components/ui/styles";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { flag } from "@/lib/flag";
import { useUserEvents } from "@/lib/useUserEvents";
import type { ThreadSummary } from "@/server/backend/types";
import { dmApi } from "./api";
import { isKeptMarker, parseIcebreaker } from "./preview";

export function ChatsList({ me, initial }: { me: string; initial: ThreadSummary[] }) {
  const t = useTranslations("chats");
  const format = useFormatter();
  const [threads, setThreads] = useState(initial);
  const [q, setQ] = useState("");
  const [showArchived, setShowArchived] = useState(false);

  const refresh = useCallback(() => {
    void dmApi.list().then((r) => setThreads(r.threads)).catch(() => {});
  }, []);
  useUserEvents(
    me,
    (e) => {
      if (e.type === "dm_message" || e.type === "dm_read" || e.type === "dm_removed" || e.type === "kept") refresh();
    },
    refresh,
  );

  // Search is a prefix match over YOUR connections only — there is no global directory.
  const needle = q.trim().toLowerCase().replace(/^@/, "");
  const matches = useMemo(
    () => threads.filter((th) => !needle || th.partner.username.startsWith(needle)),
    [threads, needle],
  );
  const active = matches.filter((th) => !th.archived);
  const archived = matches.filter((th) => th.archived);

  const preview = (th: ThreadSummary) => {
    const l = th.last;
    if (!l) return "";
    if (isKeptMarker(l)) return t("keptMarker");
    if (parseIcebreaker(l.body)) return t("icebreaker");
    return `${l.senderId === me ? t("you") : ""}${l.body ?? ""}`;
  };
  const when = (at: number) => {
    const d = new Date(at);
    const today = new Date();
    return d.toDateString() === today.toDateString()
      ? format.dateTime(d, { hour: "numeric", minute: "2-digit" })
      : format.dateTime(d, { day: "numeric", month: "short" });
  };

  const row = (th: ThreadSummary) => (
    <li key={th.threadId}>
      <Link
        href={`/chats/${th.threadId}`}
        className="flex items-center gap-3 rounded-2xl px-2 py-2.5 transition hover:bg-surface active:scale-[0.99]"
      >
        <Avatar emoji={th.partner.avatar_emoji} color={th.partner.avatar_color} size="md" />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <span className="truncate font-display text-lg font-black" dir="ltr">@{th.partner.username}</span>
            {th.partner.country && <span aria-hidden="true">{flag(th.partner.country)}</span>}
            {th.pinned && <span title={t("pinned")} aria-label={t("pinned")}>📌</span>}
            {th.muted && <span title={t("muted")} aria-label={t("muted")}>🔕</span>}
          </span>
          <span dir="auto" className={cn("block truncate text-sm", th.unread ? "font-bold text-espresso" : "text-cocoa")}>
            {preview(th)}
          </span>
        </span>
        <span className="flex shrink-0 flex-col items-end gap-1">
          <span className={cn("text-xs", th.unread ? "font-bold text-coral-ink" : "text-cocoa")}>
            {when(th.last?.at ?? th.keptAt)}
          </span>
          {th.unread > 0 && (
            <span className="min-w-6 rounded-full bg-coral px-1.5 py-0.5 text-center text-xs font-black text-white">
              {th.unread > 99 ? "99+" : th.unread}
            </span>
          )}
        </span>
      </Link>
    </li>
  );

  return (
    <>
      <div className="relative">
        <span className="pointer-events-none absolute inset-y-0 start-4 flex items-center text-cocoa" aria-hidden="true">🔍</span>
        <input
          type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("searchPlaceholder")}
          aria-label={t("searchPlaceholder")} autoCapitalize="none" spellCheck={false} className={cn(input, "ps-11")}
        />
      </div>

      {threads.length === 0 ? (
        <section className="mt-16 flex flex-col items-center text-center">
          <div className="relative mb-5 flex h-28 w-28 items-center justify-center rounded-full bg-sunshine-tint text-6xl" aria-hidden="true">
            🫶<span className="absolute -end-1 top-1 rotate-12 text-3xl">✨</span>
          </div>
          <h2 className="font-display text-2xl font-black">{t("emptyTitle")}</h2>
          <p className="mt-2 max-w-xs text-cocoa">{t("emptyBody")}</p>
          <Link href="/match" className={cn(btn.primary, "mt-6")}>{t("emptyCta")}</Link>
        </section>
      ) : (
        <>
          {needle && matches.length === 0 && <p className="mt-8 text-center text-cocoa">{t("noResults", { q })}</p>}
          <ul className="mt-3 flex flex-col">{active.map(row)}</ul>
          {archived.length > 0 && (
            <div className="mt-4">
              <button type="button" onClick={() => setShowArchived((v) => !v)} className={cn(btn.ghost, "text-sm")}>
                🗂️ {showArchived ? t("hideArchived") : t("showArchived", { count: archived.length })}
              </button>
              {showArchived && <ul className="mt-1 flex flex-col opacity-80">{archived.map(row)}</ul>}
            </div>
          )}
        </>
      )}
    </>
  );
}
