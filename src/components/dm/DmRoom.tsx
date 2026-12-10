"use client";
import { useFormatter, useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";
import { Avatar } from "@/components/Avatar";
import { Bubble, ProfileSheet, TypingBubble, type UiMsg } from "@/components/chat/ChatParts";
import { modeStyle } from "@/components/chat/modeStyle";
import { chatApi, ChatApiError } from "@/components/chat/api";
import { btn } from "@/components/ui/styles";
import { Link, useRouter } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { flag } from "@/lib/flag";
import { useUserEvents } from "@/lib/useUserEvents";
import type { DmMessage, ThreadDetail } from "@/server/backend/types";
import { dmApi, type Presence } from "./api";
import { isKeptMarker, parseIcebreaker } from "./preview";

type Msg = DmMessage & { status?: "sending" | "failed" };

/** DmMessage → the shape the shared chat bubble renders. */
const asBubble = (m: Msg): UiMsg => ({
  id: m.id, senderId: m.senderId ?? "", kind: "text", body: m.body ?? "", replyTo: m.replyTo ?? undefined, at: m.at,
  reactions: m.reactions, status: m.status,
});

export function DmRoom({
  me, myInterests, initial,
}: {
  me: string;
  myInterests: string[];
  initial: { thread: ThreadDetail; messages: DmMessage[]; hasMore: boolean; presence: Presence };
}) {
  const t = useTranslations("dm");
  const tc = useTranslations("chat");
  const format = useFormatter();
  const router = useRouter();

  const [thread, setThread] = useState(initial.thread);
  const [msgs, setMsgs] = useState<Msg[]>(initial.messages);
  const [hasMore, setHasMore] = useState(initial.hasMore);
  const [presence, setPresence] = useState(initial.presence);
  const [partnerRead, setPartnerRead] = useState(initial.thread.partnerLastReadAt);
  const [typing, setTyping] = useState(false);
  const [text, setText] = useState("");
  const [replyTo, setReplyTo] = useState<Msg | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [removed, setRemoved] = useState(false);
  const [profile, setProfile] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const id = thread.threadId;
  const name = `@${thread.partner.username}`;
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTyping = useRef(0);
  const stickToBottom = useRef(true);

  const flash = (m: string) => {
    setNotice(m);
    setTimeout(() => setNotice(null), 2500);
  };

  const markRead = useCallback(() => {
    if (document.visibilityState === "visible") void dmApi.read(id).catch(() => {});
  }, [id]);

  useEffect(() => {
    markRead();
    const onVis = () => markRead();
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [markRead]);

  // presence: keep me "online" + refresh the partner's status
  useEffect(() => {
    const tick = () => {
      void chatApi.heartbeat().catch(() => {});
      void dmApi.open(id).then((r) => setPresence(r.presence)).catch(() => {});
    };
    const iv = setInterval(tick, 20_000);
    return () => clearInterval(iv);
  }, [id]);

  const refetch = useCallback(() => {
    void dmApi
      .open(id)
      .then((r) => {
        setThread(r.thread);
        setPresence(r.presence);
        setPartnerRead(r.thread.partnerLastReadAt);
        setMsgs((cur) => {
          const pending = cur.filter((m) => m.status);
          const ids = new Set(r.messages.map((m) => m.id));
          return [...r.messages, ...pending.filter((m) => !ids.has(m.id))];
        });
      })
      .catch((e) => {
        if (e instanceof ChatApiError && e.status === 404) setRemoved(true);
      });
  }, [id]);

  useUserEvents(
    me,
    (e) => {
      if (!("threadId" in e) || e.threadId !== id) return;
      switch (e.type) {
        case "dm_message":
          setMsgs((list) => {
            const i = list.findIndex((x) => x.id === e.msg.id);
            return i >= 0 ? list.map((x, j) => (j === i ? e.msg : x)) : [...list, e.msg];
          });
          if (e.msg.senderId !== me) {
            setTyping(false);
            setPresence({ online: true, lastSeen: Date.now() });
            markRead();
          }
          break;
        case "dm_typing":
          setTyping(true);
          setPresence({ online: true, lastSeen: Date.now() });
          if (typingTimer.current) clearTimeout(typingTimer.current);
          typingTimer.current = setTimeout(() => setTyping(false), 4000);
          break;
        case "dm_reaction":
          setMsgs((list) =>
            list.map((m) => {
              if (m.id !== e.msgId) return m;
              const r = { ...m.reactions };
              if (e.emoji) r[e.userId] = e.emoji;
              else delete r[e.userId];
              return { ...m, reactions: r };
            }),
          );
          break;
        case "dm_read":
          if (e.by !== me) setPartnerRead(e.at); // only the partner's reads matter for "Seen"
          break;
        case "dm_removed":
          setRemoved(true);
          break;
      }
    },
    refetch,
  );

  useEffect(() => {
    if (stickToBottom.current) endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [msgs.length, typing]);
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, []);

  async function loadOlder() {
    const first = msgs.find((m) => !m.status);
    if (!first) return;
    stickToBottom.current = false;
    const r = await dmApi.open(id, first.at).catch(() => null);
    if (!r) return;
    setMsgs((cur) => [...r.messages.filter((m) => !cur.some((c) => c.id === m.id)), ...cur]);
    setHasMore(r.hasMore);
    setTimeout(() => (stickToBottom.current = true), 300);
  }

  async function deliver(m: Msg) {
    setMsgs((list) => [...list.filter((x) => x.id !== m.id), { ...m, status: "sending" }]);
    try {
      const { msg } = await dmApi.send(id, m.id, m.body ?? "", m.replyTo);
      setMsgs((list) => list.map((x) => (x.id === msg.id ? { ...msg, reactions: x.reactions } : x)));
    } catch (e) {
      setMsgs((list) => list.map((x) => (x.id === m.id ? { ...x, status: "failed" } : x)));
      if (e instanceof ChatApiError && e.status === 429) flash(tc("tooMany"));
      if (e instanceof ChatApiError && (e.status === 403 || e.status === 404)) flash(t("cantMessage"));
    }
  }

  function sendText() {
    const body = text.trim();
    if (!body || removed) return;
    stickToBottom.current = true;
    void deliver({
      id: crypto.randomUUID(), threadId: id, senderId: me, kind: "text", body: body.slice(0, 2000),
      replyTo: replyTo?.id ?? null, at: Date.now(), reactions: {}, fromRandom: false,
    });
    setText("");
    setReplyTo(null);
    inputRef.current?.focus();
  }

  function react(m: Msg, emoji: string | null) {
    setSelected(null);
    setMsgs((list) =>
      list.map((x) => {
        if (x.id !== m.id) return x;
        const r = { ...x.reactions };
        if (emoji) r[me] = emoji;
        else delete r[me];
        return { ...x, reactions: r };
      }),
    );
    void dmApi.react(id, m.id, emoji).catch(() => {});
  }

  async function setFlag(flags: { pinned?: boolean; archived?: boolean; muted?: boolean }) {
    setMenu(false);
    setThread((th) => ({ ...th, ...flags }));
    await dmApi.settings(id, flags).catch(() => {});
    if (flags.archived) router.push("/chats");
  }

  async function remove() {
    setConfirmRemove(false);
    await dmApi.remove(id).catch(() => {});
    router.push("/chats");
  }

  const byId = new Map(msgs.map((m) => [m.id, m]));
  const lastMine = [...msgs].reverse().find((m) => m.senderId === me && !m.status);
  const status = presence
    ? presence.online
      ? t("online")
      : t("lastSeen", { time: format.relativeTime(new Date(presence.lastSeen)) })
    : null;

  let lastDay = "";
  return (
    <div className="fixed inset-0 z-40 mx-auto flex max-w-md flex-col bg-cream">
      <header className="pt-safe sticky top-0 z-20 border-b border-sand bg-surface/95 backdrop-blur">
        <div className="flex items-center gap-2 px-3 py-2">
          <Link href="/chats" aria-label={t("backToChats")} className="flex h-10 w-10 items-center justify-center rounded-full text-xl text-cocoa hover:bg-sand/60">
            <span className="inline-block rtl:rotate-180" aria-hidden="true">←</span>
          </Link>
          <button type="button" onClick={() => setProfile(true)} className="flex min-w-0 flex-1 items-center gap-2.5 rounded-2xl p-1 text-start hover:bg-sand/40">
            <span className="relative">
              <Avatar emoji={thread.partner.avatar_emoji} color={thread.partner.avatar_color} size="sm" />
              {presence?.online && <span className="absolute -bottom-0.5 -end-0.5 h-3.5 w-3.5 rounded-full border-2 border-surface bg-mint" />}
            </span>
            <span className="min-w-0">
              <span className="block truncate font-display font-black" dir="ltr">
                {name} {thread.partner.country && <span aria-hidden="true">{flag(thread.partner.country)}</span>}
              </span>
              <span className={cn("block text-xs", typing ? "font-bold text-coral-ink" : presence?.online ? "font-semibold text-mint-ink" : "text-cocoa")}>
                {typing ? t("typing") : status ?? " "}
              </span>
            </span>
          </button>
          <div className="relative">
            <button type="button" onClick={() => setMenu((v) => !v)} aria-label={t("more")} aria-expanded={menu} className="flex h-10 w-10 items-center justify-center rounded-full text-2xl text-cocoa hover:bg-sand/60">
              ⋯
            </button>
            {menu && (
              <div role="menu" className="absolute end-0 top-11 z-30 w-60 animate-pop-in overflow-hidden rounded-2xl bg-surface shadow-lift">
                <MenuItem onClick={() => void setFlag({ pinned: !thread.pinned })}>📌 {thread.pinned ? t("unpin") : t("pin")}</MenuItem>
                <MenuItem onClick={() => void setFlag({ muted: !thread.muted })}>🔕 {thread.muted ? t("unmute") : t("mute")}</MenuItem>
                <MenuItem onClick={() => void setFlag({ archived: !thread.archived })}>🗂️ {thread.archived ? t("unarchive") : t("archive")}</MenuItem>
                <MenuItem danger onClick={() => { setMenu(false); setConfirmRemove(true); }}>✕ {t("remove")}</MenuItem>
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto px-3 py-2" onClick={(e) => e.target === e.currentTarget && (setSelected(null), setMenu(false))}>
        {hasMore && (
          <div className="flex justify-center py-2">
            <button type="button" onClick={() => void loadOlder()} className={cn(btn.ghost, "text-sm")}>{t("loadOlder")}</button>
          </div>
        )}
        <ul className="flex flex-col gap-2">
          {msgs.map((m) => {
            const day = new Date(m.at).toDateString();
            const sep = day !== lastDay;
            lastDay = day;
            const ib = m.kind === "system" ? parseIcebreaker(m.body) : null;
            return (
              <li key={m.id}>
                {sep && (
                  <p className="my-3 text-center text-xs font-bold text-cocoa">
                    {format.dateTime(new Date(m.at), { weekday: "short", day: "numeric", month: "short" })}
                  </p>
                )}
                {isKeptMarker(m) ? (
                  <p className="mx-auto my-2 w-fit rounded-full bg-mint/15 px-4 py-1.5 text-center text-sm font-bold text-mint-ink">
                    {t("keptOn", { date: format.dateTime(new Date(m.at), { dateStyle: "medium" }) })}
                  </p>
                ) : ib ? (
                  <div className="my-2 flex justify-center">
                    <div className={cn("max-w-[85%] rounded-card border-2 border-dashed border-sand px-4 py-3 text-center", modeStyle[ib.mode].tint)}>
                      <p className="text-xs font-black uppercase tracking-wide text-cocoa">🎲 {tc("icebreaker")}</p>
                      <p className="mt-1 font-display text-lg font-extrabold">{tc(`icebreakers.${ib.mode}.${ib.n}`)}</p>
                    </div>
                  </div>
                ) : m.kind === "text" ? (
                  <Bubble
                    msg={asBubble(m)} mine={m.senderId === me} mode="friends" myId={me} partnerName={name}
                    replyTo={m.replyTo && byId.get(m.replyTo) ? asBubble(byId.get(m.replyTo)!) : undefined}
                    selected={selected === m.id}
                    onSelect={() => setSelected((s) => (s === m.id ? null : m.id))}
                    onReact={(e) => react(m, e)}
                    onReply={() => {
                      setReplyTo(m);
                      setSelected(null);
                      inputRef.current?.focus();
                    }}
                    onRetry={() => void deliver(m)}
                  />
                ) : null}
                {lastMine?.id === m.id && partnerRead !== null && partnerRead >= m.at && (
                  <p className="mt-0.5 pe-2 text-end text-[11px] font-semibold text-mint-ink">✓✓ {t("seen")}</p>
                )}
              </li>
            );
          })}
        </ul>
        {typing && <div className="mt-2"><TypingBubble name={name} /></div>}
        <div ref={endRef} className="h-2" />
      </main>

      {notice && <p role="status" className="mx-auto mb-2 animate-pop-in rounded-full bg-espresso px-4 py-1.5 text-sm font-semibold text-cream">{notice}</p>}

      <footer className="pb-safe border-t border-sand bg-surface px-3 pt-2">
        {removed ? (
          <div className="flex flex-col items-center gap-2 py-3 text-center">
            <p className="font-semibold text-cocoa">{t("removed")}</p>
            <Link href="/chats" className={btn.secondary}>{t("backToChats")}</Link>
          </div>
        ) : (
          <>
            {replyTo && (
              <div className="mb-2 flex items-center gap-2 rounded-2xl border-s-4 border-coral bg-cream px-3 py-1.5 text-sm">
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-bold text-coral-ink">
                    {tc("replyingTo", { name: replyTo.senderId === me ? tc("you") : name })}
                  </span>
                  <span dir="auto" className="block truncate text-cocoa">{replyTo.body}</span>
                </span>
                <button type="button" onClick={() => setReplyTo(null)} aria-label={tc("close")} className="px-2 text-cocoa">✕</button>
              </div>
            )}
            <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); sendText(); }}>
              <textarea
                ref={inputRef} value={text} rows={1} dir="auto" maxLength={2000}
                onChange={(e) => {
                  setText(e.target.value);
                  if (e.target.value && Date.now() - lastTyping.current > 3000) {
                    lastTyping.current = Date.now();
                    void dmApi.typing(id).catch(() => {});
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && window.matchMedia("(pointer: fine)").matches) {
                    e.preventDefault();
                    sendText();
                  }
                }}
                placeholder={t("placeholder", { name })} aria-label={t("placeholder", { name })}
                className="field-sizing-content max-h-32 min-h-11 flex-1 resize-none rounded-3xl border-2 border-sand bg-white px-4 py-2.5 text-[15px] focus:border-coral focus:outline-none"
              />
              <button
                type="submit" disabled={!text.trim()} aria-label={tc("send")}
                className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-coral text-white shadow-soft transition active:scale-90", !text.trim() && "opacity-40")}
              >
                <svg viewBox="0 0 24 24" className="h-5 w-5 rtl:-scale-x-100" fill="currentColor" aria-hidden="true">
                  <path d="M3.4 20.4 21 12 3.4 3.6l-.1 6.5L15 12l-11.7 1.9z" />
                </svg>
              </button>
            </form>
            <div className="h-2" />
          </>
        )}
      </footer>

      {confirmRemove && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-espresso/40 p-4 sm:items-center" role="dialog" aria-modal="true">
          <div className="w-full max-w-sm animate-pop-in rounded-card bg-surface p-6 text-center shadow-lift">
            <h2 className="font-display text-2xl font-black">{t("removeTitle", { name })}</h2>
            <p className="mt-2 text-cocoa">{t("removeBody")}</p>
            <div className="mt-6 flex flex-col gap-2">
              <button type="button" onClick={() => setConfirmRemove(false)} className={cn(btn.primary, "w-full")} autoFocus>{t("cancel")}</button>
              <button type="button" onClick={() => void remove()} className={cn(btn.secondary, "w-full text-brick-ink")}>{t("removeConfirm")}</button>
            </div>
          </div>
        </div>
      )}
      {profile && <ProfileSheet partner={thread.partner} mine={myInterests} onClose={() => setProfile(false)} />}
    </div>
  );
}

function MenuItem({ children, onClick, danger }: { children: React.ReactNode; onClick: () => void; danger?: boolean }) {
  return (
    <button type="button" role="menuitem" onClick={onClick} className={cn("block w-full px-4 py-3 text-start font-semibold hover:bg-cream", danger ? "text-brick-ink" : "text-espresso")}>
      {children}
    </button>
  );
}
