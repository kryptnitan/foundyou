"use client";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";
import { Confetti, PoppingHeart } from "@/components/Celebration";
import { btn } from "@/components/ui/styles";
import { useRouter } from "@/i18n/navigation";
import { ICEBREAKER_COUNT, MAX_MESSAGE_LENGTH } from "@/lib/chat";
import { cn } from "@/lib/cn";
import type { Mode } from "@/lib/constants";
import type { EndReason, ServerEvent } from "@/lib/events";
import { useUserEvents } from "@/lib/useUserEvents";
import type { SessionView } from "@/server/chat/service";
import { ChatApiError, chatApi } from "./api";
import {
  Bubble, ChatHeader, ConfirmLeave, EndedCard, MatchedCard, ProfileSheet, Searching, TypingBubble, type UiMsg,
} from "./ChatParts";

type Phase = "loading" | "searching" | "chatting" | "ended" | "kept";
type Ended = {
  reason: EndReason | "you"; name: string; sessionId: string | null;
  /** held for the keep window because someone tapped Keep */
  retained: boolean; iKept: boolean; partnerKept: boolean;
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const HEARTBEAT_MS = 10_000;
const SEARCH_POLL_MS = 3_000;

export function ChatRoom({ me, initialMode }: { me: { id: string; interests: string[] }; initialMode: Mode }) {
  const t = useTranslations("chat");
  const router = useRouter();

  const [phase, setPhase] = useState<Phase>("loading");
  const [mode, setMode] = useState<Mode>(initialMode);
  const [session, setSession] = useState<SessionView | null>(null);
  const [msgs, setMsgs] = useState<UiMsg[]>([]);
  const [partnerTyping, setPartnerTyping] = useState(false);
  const [seenId, setSeenId] = useState<string | null>(null);
  const [ended, setEnded] = useState<Ended | null>(null);
  const [keepers, setKeepers] = useState<string[]>([]);
  const [kept, setKept] = useState<{ threadId: string; name: string } | null>(null);
  const [replyTo, setReplyTo] = useState<UiMsg | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<null | "next" | "close">(null);
  const [showProfile, setShowProfile] = useState(false);
  const [text, setText] = useState("");
  const [seconds, setSeconds] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);

  const sessionRef = useRef<SessionView | null>(null);
  const searchingRef = useRef(false);
  /** Bumped on every new search so an older polling loop knows to stop. */
  const searchGen = useRef(0);
  /** True only when the user explicitly cancelled searching. */
  const cancelledRef = useRef(false);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTypingSent = useRef(0);
  const usedIcebreakers = useRef<number[]>([]);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const flash = (m: string) => {
    setNotice(m);
    setTimeout(() => setNotice(null), 2500);
  };

  const enterSession = useCallback((s: SessionView) => {
    searchingRef.current = false;
    sessionRef.current = s;
    setSession(s);
    setMode(s.mode);
    setMsgs(s.messages);
    setKeepers(s.keepers);
    setSeenId(null);
    setEnded(null);
    setReplyTo(null);
    setPhase("chatting");
  }, []);

  const modeRef = useRef<Mode>(initialMode);
  modeRef.current = mode;
  const keepersRef = useRef<string[]>([]);
  keepersRef.current = keepers;

  const onEnded = useCallback((reason: EndReason | "you", retained = false) => {
    const s = sessionRef.current;
    sessionRef.current = null;
    const ks = keepersRef.current;
    setEnded({
      reason, name: s ? `@${s.partner.username}` : "", sessionId: s?.id ?? null, retained,
      iKept: ks.includes(me.id), partnerKept: !!s && ks.includes(s.partner.id),
    });
    setMsgs([]); // the chat is gone from this screen (and from the server unless someone kept it)
    setSession(null);
    setPartnerTyping(false);
    setShowProfile(false);
    setConfirm(null);
    setPhase("ended");
  }, [me.id]);

  const celebrate = useCallback((threadId: string, name: string) => {
    if (searchingRef.current) void chatApi.cancel(modeRef.current).catch(() => {}); // leave the queue
    searchingRef.current = false;
    sessionRef.current = null;
    setKept({ threadId, name });
    setPhase("kept");
    setTimeout(() => router.push(`/chats/${threadId}`), 3500);
  }, [router]);

  // ── searching
  const search = useCallback(
    async (m: Mode) => {
      const gen = ++searchGen.current;
      searchingRef.current = true;
      cancelledRef.current = false;
      sessionRef.current = null;
      setSession(null);
      setMsgs([]);
      setEnded(null);
      setSeconds(0);
      setPhase("searching");
      while (searchingRef.current && gen === searchGen.current) {
        try {
          const r = await chatApi.find(m);
          if (r.status === "matched") {
            // The realtime "matched" event may have delivered this same session already.
            if ((sessionRef.current as SessionView | null)?.id === r.session.id) return;
            if (cancelledRef.current) await chatApi.leave(r.session.id, "skipped"); // matched as they cancelled
            else if (gen === searchGen.current) enterSession(r.session);
            return;
          }
        } catch (e) {
          if (e instanceof ChatApiError && e.status === 401) return router.replace("/login");
          if (e instanceof ChatApiError && e.status === 403) return router.replace("/suspended");
          await sleep(e instanceof ChatApiError && e.status === 429 ? 8_000 : 2_000);
        }
        await sleep(SEARCH_POLL_MS);
      }
    },
    [enterSession, router],
  );

  useEffect(() => {
    if (phase !== "searching") return;
    const id = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [phase]);

  // ── first load: resume an active chat (e.g. after refresh) or start searching
  useEffect(() => {
    let alive = true;
    chatApi
      .state()
      .then((r) => {
        if (!alive) return;
        if (r.status === "matched") enterSession(r.session);
        else void search(initialMode);
      })
      .catch(() => alive && void search(initialMode));
    return () => {
      alive = false;
      searchingRef.current = false;
    };
  }, [enterSession, search, initialMode]);

  // ── presence heartbeat (+ fallback in case a realtime "ended" event was missed)
  useEffect(() => {
    const id = setInterval(async () => {
      try {
        const r = await chatApi.heartbeat();
        const cur = sessionRef.current;
        if (cur && (r.status !== "matched" || r.session.id !== cur.id)) onEnded("disconnected");
      } catch {}
    }, HEARTBEAT_MS);
    return () => clearInterval(id);
  }, [onEnded]);

  // ── realtime
  const markSeen = useCallback((m: UiMsg) => {
    const s = sessionRef.current;
    if (s && m.senderId !== me.id && document.visibilityState === "visible") void chatApi.seen(s.id, m.id).catch(() => {});
  }, [me.id]);

  useUserEvents(
    me.id,
    (e: ServerEvent) => {
      if (e.type === "account") return router.replace("/suspended");
      if (!("sessionId" in e)) return; // DM events are handled elsewhere
      if (e.type === "kept") {
        const name = sessionRef.current ? `@${sessionRef.current.partner.username}` : (ended?.name ?? "");
        celebrate(e.threadId, name);
        return;
      }
      if (e.type === "keep" && ended?.sessionId === e.sessionId) {
        setEnded((x) => (x ? { ...x, partnerKept: true, retained: true } : x));
        return;
      }
      if (e.type === "matched") {
        if (searchingRef.current) void chatApi.state().then((r) => r.status === "matched" && enterSession(r.session));
        return;
      }
      if (e.sessionId !== sessionRef.current?.id) return;
      switch (e.type) {
        case "message":
          setMsgs((list) => {
            const i = list.findIndex((x) => x.id === e.msg.id);
            if (i >= 0) return list.map((x, j) => (j === i ? e.msg : x));
            return [...list, e.msg];
          });
          if (e.msg.senderId !== me.id) {
            setPartnerTyping(false);
            markSeen(e.msg);
          }
          break;
        case "typing":
          setPartnerTyping(true);
          if (typingTimer.current) clearTimeout(typingTimer.current);
          typingTimer.current = setTimeout(() => setPartnerTyping(false), 4000);
          break;
        case "reaction":
          setMsgs((list) =>
            list.map((m) => {
              if (m.id !== e.msgId) return m;
              const r = { ...(m.reactions ?? {}) };
              if (e.emoji) r[e.userId] = e.emoji;
              else delete r[e.userId];
              return { ...m, reactions: r };
            }),
          );
          break;
        case "seen":
          setSeenId(e.msgId);
          break;
        case "keep":
          setKeepers((k) => (k.includes(e.by) ? k : [...k, e.by]));
          break;
        case "ended":
          onEnded(e.reason, e.retained);
          break;
      }
    },
    () => {
      // Reconnected: catch up on anything missed.
      void chatApi.state().then((r) => {
        const cur = sessionRef.current;
        if (cur && r.status === "matched" && r.session.id === cur.id) setMsgs(r.session.messages);
        else if (cur) onEnded("disconnected");
      }).catch(() => {});
    },
  );

  // ── leaving
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (phase === "chatting" && msgs.length > 0) e.preventDefault();
    };
    const onHide = () => {
      if (searchingRef.current) chatApi.beacon("cancel", { mode });
    };
    window.addEventListener("beforeunload", warn);
    window.addEventListener("pagehide", onHide);
    return () => {
      window.removeEventListener("beforeunload", warn);
      window.removeEventListener("pagehide", onHide);
    };
  }, [phase, msgs.length, mode]);

  async function leave(kind: "next" | "close") {
    setConfirm(null);
    const s = sessionRef.current;
    sessionRef.current = null;
    if (s) await chatApi.leave(s.id, kind === "next" ? "skipped" : "left").catch(() => {});
    if (kind === "next") void search(mode);
    else router.push("/match");
  }
  const requestLeave = (kind: "next" | "close") =>
    phase === "chatting" && msgs.length > 0 ? setConfirm(kind) : void leave(kind);

  function cancelSearch() {
    searchingRef.current = false;
    cancelledRef.current = true;
    void chatApi.cancel(mode).catch(() => {});
    router.push("/match");
  }

  // ── keeping
  async function keep() {
    const sid = sessionRef.current?.id ?? ended?.sessionId;
    if (!sid) return;
    const name = sessionRef.current ? `@${sessionRef.current.partner.username}` : (ended?.name ?? "");
    setKeepers((k) => (k.includes(me.id) ? k : [...k, me.id]));
    setEnded((x) => (x ? { ...x, iKept: true } : x));
    try {
      const r = await chatApi.keep(sid);
      if (r.status === "kept") celebrate(r.threadId, name);
    } catch (e) {
      setKeepers((k) => k.filter((x) => x !== me.id));
      setEnded((x) => (x ? { ...x, iKept: false } : x));
      if (e instanceof ChatApiError && e.status === 409) setEnded((x) => (x ? { ...x, retained: false } : x));
      else flash(t("keepFailed"));
    }
  }

  // ── sending
  async function deliver(m: UiMsg) {
    const s = sessionRef.current;
    if (!s) return;
    setMsgs((list) => [...list.filter((x) => x.id !== m.id), { ...m, status: "sending" }]);
    try {
      const { msg } = await chatApi.send(
        m.kind === "icebreaker"
          ? { sessionId: s.id, clientId: m.id, icebreaker: m.key }
          : { sessionId: s.id, clientId: m.id, body: m.body, replyTo: m.replyTo },
      );
      setMsgs((list) => list.map((x) => (x.id === msg.id ? { ...msg, reactions: x.reactions } : x)));
    } catch (e) {
      setMsgs((list) => list.map((x) => (x.id === m.id ? { ...x, status: "failed" } : x)));
      if (e instanceof ChatApiError && e.status === 429) flash(t("tooMany"));
      if (e instanceof ChatApiError && e.status === 409) onEnded("disconnected");
    }
  }

  function sendText() {
    const body = text.trim();
    if (!body || !sessionRef.current) return;
    void deliver({
      id: crypto.randomUUID(), senderId: me.id, kind: "text", body: body.slice(0, MAX_MESSAGE_LENGTH),
      replyTo: replyTo?.id, at: Date.now(),
    });
    setText("");
    setReplyTo(null);
    inputRef.current?.focus();
  }

  function sendIcebreaker() {
    const pool = [...Array(ICEBREAKER_COUNT).keys()].filter((i) => !usedIcebreakers.current.includes(i));
    const key = (pool.length ? pool : [...Array(ICEBREAKER_COUNT).keys()])[Math.floor(Math.random() * (pool.length || ICEBREAKER_COUNT))];
    usedIcebreakers.current = pool.length ? [...usedIcebreakers.current, key] : [key];
    void deliver({ id: crypto.randomUUID(), senderId: me.id, kind: "icebreaker", key, at: Date.now() });
  }

  function onType(v: string) {
    setText(v);
    const s = sessionRef.current;
    if (s && v && Date.now() - lastTypingSent.current > 3000) {
      lastTypingSent.current = Date.now();
      void chatApi.typing(s.id).catch(() => {});
    }
  }

  function react(m: UiMsg, emoji: string | null) {
    const s = sessionRef.current;
    setSelected(null);
    if (!s) return;
    setMsgs((list) =>
      list.map((x) => {
        if (x.id !== m.id) return x;
        const r = { ...(x.reactions ?? {}) };
        if (emoji) r[me.id] = emoji;
        else delete r[me.id];
        return { ...x, reactions: r };
      }),
    );
    void chatApi.react(s.id, m.id, emoji).catch(() => {});
  }

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [msgs.length, partnerTyping]);

  // ── render
  if (phase === "loading") {
    return <div className="flex min-h-dvh items-center justify-center text-cocoa" aria-busy="true">…</div>;
  }
  if (phase === "searching") return <Searching mode={mode} seconds={seconds} onCancel={cancelSearch} />;
  if (phase === "kept" && kept) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center bg-cream px-6 text-center">
        <Confetti />
        <PoppingHeart />
        <h1 className="mt-6 font-display text-4xl font-black" dir="ltr">
          <span className="text-espresso">Found</span><span className="text-coral">You</span>! 🎉
        </h1>
        <p className="mt-3 max-w-xs text-lg text-espresso">{t("keptBody", { name: kept.name })}</p>
        <button type="button" onClick={() => router.push(`/chats/${kept.threadId}`)} className={cn(btn.primary, "mt-8 w-full max-w-xs py-4")}>
          {t("openChat")}
        </button>
      </div>
    );
  }
  if (phase === "ended" || !session) {
    const reason = ended?.reason ?? "disconnected";
    const name = ended?.name ?? "";
    const text =
      reason === "you" ? t("endedYou")
      : reason === "skipped" ? t("endedSkipped", { name })
      : reason === "left" ? t("endedLeft", { name })
      : t("endedDisconnected", { name });
    const retained = !!ended?.retained;
    const keepSlot = retained ? (
      ended?.iKept ? (
        <p className="mt-5 rounded-2xl bg-mint/15 px-4 py-2.5 text-sm font-bold text-mint-ink">✓ {t("keepWaiting", { name })}</p>
      ) : (
        <div className="mt-5 flex w-full max-w-xs flex-col items-center gap-2 rounded-card bg-rose-tint p-4">
          {ended?.partnerKept && <p className="text-sm font-bold text-rose-ink">{t("partnerWantsKeep", { name })}</p>}
          <button type="button" onClick={() => void keep()} className="w-full rounded-full bg-rose px-4 py-3 font-display font-extrabold text-white">
            💛 {t("keepIt")}
          </button>
        </div>
      )
    ) : null;
    return (
      <>
        <EndedCard text={text} retained={retained} keepSlot={keepSlot} onFindNew={() => void search(mode)} onChangeMode={() => router.push("/match")} />
        {notice && <p role="status" className="fixed inset-x-0 bottom-6 mx-auto w-fit rounded-full bg-espresso px-4 py-1.5 text-sm font-semibold text-cream">{notice}</p>}
      </>
    );
  }

  const partnerName = `@${session.partner.username}`;
  const lastMine = [...msgs].reverse().find((m) => m.senderId === me.id && !m.status);
  const byId = new Map(msgs.map((m) => [m.id, m]));

  return (
    // fixed + inset-0: the chat fills the screen exactly (keyboard-friendly, ignores page banners)
    <div className="fixed inset-0 z-10 mx-auto flex max-w-md flex-col bg-cream">
      <ChatHeader
        partner={session.partner} mode={mode}
        onClose={() => requestLeave("close")} onNext={() => requestLeave("next")} onProfile={() => setShowProfile(true)}
        iKept={keepers.includes(me.id)} partnerKept={keepers.includes(session.partner.id)} onKeep={() => void keep()}
      />

      <main className="flex-1 overflow-y-auto px-3 py-2" onClick={(e) => e.target === e.currentTarget && setSelected(null)}>
        <MatchedCard partner={session.partner} mine={me.interests} mode={mode} />
        <ul className="flex flex-col gap-2">
          {msgs.map((m) => (
            <li key={m.id}>
              <Bubble
                msg={m} mine={m.senderId === me.id} mode={mode} myId={me.id} partnerName={partnerName}
                replyTo={m.replyTo ? byId.get(m.replyTo) : undefined}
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
              {lastMine?.id === m.id && seenId === m.id && (
                <p className="mt-0.5 pe-2 text-end text-[11px] font-semibold text-mint-ink">✓✓ {t("seen")}</p>
              )}
            </li>
          ))}
        </ul>
        {partnerTyping && <div className="mt-2"><TypingBubble name={partnerName} /></div>}
        <div ref={endRef} className="h-2" />
      </main>

      {notice && (
        <p role="status" className="mx-auto mb-2 animate-pop-in rounded-full bg-espresso px-4 py-1.5 text-sm font-semibold text-cream">{notice}</p>
      )}

      <footer className="pb-safe border-t border-sand bg-surface px-3 pt-2">
        {replyTo && (
          <div className="mb-2 flex items-center gap-2 rounded-2xl border-s-4 border-coral bg-cream px-3 py-1.5 text-sm">
            <span className="min-w-0 flex-1">
              <span className="block text-xs font-bold text-coral-ink">
                {t("replyingTo", { name: replyTo.senderId === me.id ? t("you") : partnerName })}
              </span>
              <span dir="auto" className="block truncate text-cocoa">{replyTo.body ?? "🎲"}</span>
            </span>
            <button type="button" onClick={() => setReplyTo(null)} aria-label={t("close")} className="px-2 text-cocoa">✕</button>
          </div>
        )}
        <form
          className="flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            sendText();
          }}
        >
          <button
            type="button" onClick={sendIcebreaker} title={t("icebreaker")} aria-label={t("icebreaker")}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-sunshine-tint text-xl transition hover:scale-105 active:scale-95"
          >
            🎲
          </button>
          <textarea
            ref={inputRef}
            value={text}
            onChange={(e) => onType(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && window.matchMedia("(pointer: fine)").matches) {
                e.preventDefault();
                sendText();
              }
            }}
            rows={1}
            dir="auto"
            maxLength={MAX_MESSAGE_LENGTH}
            placeholder={t("placeholder")}
            aria-label={t("placeholder")}
            className="max-h-32 min-h-11 flex-1 resize-none rounded-3xl border-2 border-sand bg-white px-4 py-2.5 text-[15px] focus:border-coral focus:outline-none field-sizing-content"
          />
          <button
            type="submit" disabled={!text.trim()} aria-label={t("send")}
            className={cn(
              "flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-coral text-white shadow-soft transition active:scale-90",
              !text.trim() && "opacity-40",
            )}
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5 rtl:-scale-x-100" fill="currentColor" aria-hidden="true">
              <path d="M3.4 20.4 21 12 3.4 3.6l-.1 6.5L15 12l-11.7 1.9z" />
            </svg>
          </button>
        </form>
        <div className="h-2" />
      </footer>

      {confirm && <ConfirmLeave onConfirm={() => void leave(confirm)} onCancel={() => setConfirm(null)} />}
      {showProfile && <ProfileSheet partner={session.partner} mine={me.interests} onClose={() => setShowProfile(false)} />}
    </div>
  );
}
