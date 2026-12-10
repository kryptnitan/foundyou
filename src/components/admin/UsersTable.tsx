"use client";
import { useFormatter, useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";
import { Avatar } from "@/components/Avatar";
import { Flag } from "@/components/Flag";
import { btn, input } from "@/components/ui/styles";
import { cn } from "@/lib/cn";
import type { AvatarColor } from "@/lib/constants";
import type { AdminUser } from "@/lib/admin-types";
import { adminApi } from "./api";

type Row = AdminUser & { online: boolean };
type Status = "all" | "active" | "suspended" | "banned" | "admin";
type Pending = { user: Row; to: "active" | "suspended" | "banned" } | null;

export function UsersTable({ me }: { me: string }) {
  const t = useTranslations("admin");
  const format = useFormatter();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<Status>("all");
  const [page, setPage] = useState(0);
  const [data, setData] = useState<{ users: Row[]; total: number; pageSize: number } | null>(null);
  const [pending, setPending] = useState<Pending>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    void adminApi.call<{ users: Row[]; total: number; pageSize: number }>("users", { q, status, page }).then(setData).catch(() => {});
  }, [q, status, page]);
  useEffect(() => {
    const id = setTimeout(load, 200); // debounce typing
    return () => clearTimeout(id);
  }, [load]);

  async function apply() {
    if (!pending) return;
    setBusy(true);
    await adminApi.call("setStatus", { userId: pending.user.id, status: pending.to, note: note || undefined }).catch(() => {});
    setBusy(false);
    setPending(null);
    setNote("");
    load();
  }

  const filters: Status[] = ["all", "active", "suspended", "banned", "admin"];
  const label = { all: t("filterAll"), active: t("filterActive"), suspended: t("filterSuspended"), banned: t("filterBanned"), admin: t("filterAdmin") };
  const from = data ? page * data.pageSize + 1 : 0;
  const to = data ? Math.min(data.total, (page + 1) * data.pageSize) : 0;

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="search" value={q} placeholder={t("search")} aria-label={t("search")} autoCapitalize="none" spellCheck={false}
          onChange={(e) => { setQ(e.target.value); setPage(0); }}
          className={cn(input, "max-w-xs py-2")}
        />
        <div className="flex flex-wrap gap-1">
          {filters.map((f) => (
            <button
              key={f} type="button" aria-pressed={status === f} onClick={() => { setStatus(f); setPage(0); }}
              className={cn("rounded-full border-2 px-3 py-1 text-sm font-bold", status === f ? "border-espresso bg-espresso text-cream" : "border-sand bg-surface text-cocoa")}
            >
              {label[f]}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-4 overflow-x-auto rounded-card bg-surface shadow-soft">
        <table className="w-full min-w-[760px] text-sm">
          <thead>
            <tr className="border-b border-sand text-start text-xs uppercase tracking-wide text-cocoa">
              {[t("colUser"), t("colStatus"), t("colJoined"), t("colLastSeen"), t("colChats"), t("colConnections"), t("colDms"), t("colMode"), ""].map((h, i) => (
                <th key={i} className={cn("px-3 py-2.5 font-bold", i >= 4 && i <= 6 ? "text-end" : "text-start")}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data?.users.map((u) => (
              <tr key={u.id} className="border-b border-sand/70 last:border-0">
                <td className="px-3 py-2">
                  <span className="flex items-center gap-2">
                    <span className="relative">
                      <Avatar emoji={u.avatar_emoji} color={u.avatar_color as AvatarColor} size="sm" />
                      {u.online && <span title={t("onlineNow")} className="absolute -bottom-0.5 -end-0.5 h-3 w-3 rounded-full border-2 border-surface bg-mint" />}
                    </span>
                    <span className="font-bold" dir="ltr">@{u.username}</span>
                    {u.country && <Flag code={u.country} />}
                    {u.role === "admin" && <span className="rounded-full bg-espresso px-1.5 text-[10px] font-black uppercase text-cream">{t("adminBadge")}</span>}
                  </span>
                </td>
                <td className="px-3 py-2"><StatusPill status={u.status} /></td>
                <td className="px-3 py-2 whitespace-nowrap text-cocoa">{format.dateTime(new Date(u.created_at), { dateStyle: "medium" })}</td>
                <td className="px-3 py-2 whitespace-nowrap text-cocoa">
                  {u.online ? <span className="font-bold text-mint-ink">{t("onlineNow")}</span> : u.last_seen_at ? format.relativeTime(new Date(u.last_seen_at)) : t("never")}
                </td>
                <td className="px-3 py-2 text-end tabular-nums">{u.chats}</td>
                <td className="px-3 py-2 text-end tabular-nums">{u.connections}</td>
                <td className="px-3 py-2 text-end tabular-nums">{u.dms_sent}</td>
                <td className="px-3 py-2 text-cocoa">{t(u.last_mode)}</td>
                <td className="px-3 py-2 text-end whitespace-nowrap">
                  {u.id === me ? null : u.status === "active" ? (
                    <span className="flex justify-end gap-1">
                      <button type="button" onClick={() => setPending({ user: u, to: "suspended" })} className="rounded-full border-2 border-sand px-2.5 py-1 text-xs font-bold hover:border-tangerine">{t("suspend")}</button>
                      <button type="button" onClick={() => setPending({ user: u, to: "banned" })} className="rounded-full border-2 border-brick/40 px-2.5 py-1 text-xs font-bold text-brick-ink hover:bg-brick/10">{t("ban")}</button>
                    </span>
                  ) : (
                    <button type="button" onClick={() => setPending({ user: u, to: "active" })} className="rounded-full border-2 border-mint px-2.5 py-1 text-xs font-bold text-mint-ink hover:bg-mint/10">{t("reinstate")}</button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {data && data.users.length === 0 && <p className="p-6 text-center text-cocoa">{t("noUsers")}</p>}
      </div>

      {data && data.total > 0 && (
        <div className="mt-3 flex items-center justify-between text-sm text-cocoa">
          <span>{t("showing", { from, to, total: data.total })}</span>
          <span className="flex gap-2">
            <button type="button" disabled={page === 0} onClick={() => setPage((p) => p - 1)} className={cn(btn.ghost, "disabled:opacity-40")}>{t("prev")}</button>
            <button type="button" disabled={to >= data.total} onClick={() => setPage((p) => p + 1)} className={cn(btn.ghost, "disabled:opacity-40")}>{t("next")}</button>
          </span>
        </div>
      )}

      {pending && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-espresso/40 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-sm animate-pop-in rounded-card bg-surface p-6 shadow-lift">
            <h2 className="font-display text-xl font-black">
              {pending.to === "suspended" ? t("confirmSuspend", { name: pending.user.username })
                : pending.to === "banned" ? t("confirmBan", { name: pending.user.username })
                : t("confirmReinstate", { name: pending.user.username })}
            </h2>
            <p className="mt-2 text-sm text-cocoa">
              {pending.to === "suspended" ? t("confirmSuspendBody") : pending.to === "banned" ? t("confirmBanBody") : t("confirmReinstateBody")}
            </p>
            <label className="mt-4 block text-sm font-bold">
              {t("note")}
              <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} rows={2} className={cn(input, "mt-1 resize-none text-sm")} />
            </label>
            <div className="mt-5 flex gap-2">
              <button type="button" onClick={() => setPending(null)} className={cn(btn.secondary, "flex-1")}>{t("cancel")}</button>
              <button type="button" disabled={busy} onClick={() => void apply()} className={cn(btn.primary, "flex-1 py-3 text-base", pending.to === "banned" && "bg-brick hover:bg-brick-ink")}>
                {t("confirm")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function StatusPill({ status }: { status: Row["status"] }) {
  const t = useTranslations("admin");
  const s = {
    active: ["bg-mint/15 text-mint-ink", t("statusActive")],
    suspended: ["bg-tangerine/20 text-espresso", t("statusSuspended")],
    banned: ["bg-brick/15 text-brick-ink", t("statusBanned")],
  }[status];
  return <span className={cn("rounded-full px-2 py-0.5 text-xs font-bold", s[0])}>{s[1]}</span>;
}
