"use client";
import { useFormatter, useTranslations } from "next-intl";
import { Avatar } from "@/components/Avatar";
import { LogoMark } from "@/components/Logo";
import { btn } from "@/components/ui/styles";
import { REACTION_EMOJIS } from "@/lib/chat";
import { cn } from "@/lib/cn";
import type { Mode } from "@/lib/constants";
import { flag } from "@/lib/flag";
import type { PublicProfile } from "@/server/backend/types";
import type { ChatMsg } from "@/server/match/types";
import { modeStyle } from "./modeStyle";

export type UiMsg = ChatMsg & { status?: "sending" | "failed" };

// ─────────────────────────────────────────────── searching

export function Searching({ mode, seconds, onCancel }: { mode: Mode; seconds: number; onCancel: () => void }) {
  const t = useTranslations("chat");
  const tm = useTranslations("match");
  const s = modeStyle[mode];
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
      <div className="relative mb-10 flex h-56 w-56 items-center justify-center">
        <span className={cn("absolute inset-8 animate-pulse-ring rounded-full opacity-60", s.ring)} />
        <span className={cn("absolute inset-8 animate-pulse-ring rounded-full opacity-40 [animation-delay:0.6s]", s.ring)} />
        <span className={cn("absolute inset-8 animate-pulse-ring rounded-full opacity-30 [animation-delay:1.2s]", s.ring)} />
        <span className={cn("relative flex h-36 w-36 items-center justify-center rounded-full shadow-lift", s.tint)}>
          <LogoMark className="h-24 w-24 animate-bounce-soft" />
        </span>
      </div>
      <span className={cn("mb-3 rounded-full px-3 py-1 text-sm font-bold", s.chip)}>
        {s.emoji} {tm(`${mode}Title`)}
      </span>
      <h1 className="font-display text-3xl font-black" aria-live="polite">{t("searchingTitle")}</h1>
      <p className="mt-2 max-w-xs text-cocoa">{t("searchingBody")}</p>
      <p className="mt-4 font-display text-lg font-bold tabular-nums text-cocoa" dir="ltr">{t("waited", { seconds })}</p>
      <button type="button" onClick={onCancel} className={cn(btn.secondary, "mt-8 min-w-40")}>{t("cancel")}</button>
    </div>
  );
}

// ─────────────────────────────────────────────── header + banners

export function ChatHeader({
  partner, mode, onClose, onNext, onProfile, iKept, partnerKept, onKeep,
}: {
  partner: PublicProfile; mode: Mode; onClose: () => void; onNext: () => void; onProfile: () => void;
  iKept: boolean; partnerKept: boolean; onKeep: () => void;
}) {
  const t = useTranslations("chat");
  const tc = useTranslations("common");
  const tm = useTranslations("match");
  const s = modeStyle[mode];
  return (
    <header className="pt-safe sticky top-0 z-20 border-b border-sand bg-surface/95 backdrop-blur">
      <div className="flex items-center gap-2 px-3 py-2">
        <button type="button" onClick={onClose} aria-label={tc("back")} className="flex h-10 w-10 items-center justify-center rounded-full text-xl text-cocoa hover:bg-sand/60">
          <span className="inline-block rtl:rotate-180" aria-hidden="true">←</span>
        </button>
        <button type="button" onClick={onProfile} className="flex min-w-0 flex-1 items-center gap-2.5 rounded-2xl p-1 text-start hover:bg-sand/40" aria-label={t("viewProfile")}>
          <Avatar emoji={partner.avatar_emoji} color={partner.avatar_color} size="sm" />
          <span className="min-w-0">
            <span className="block truncate font-display font-black" dir="ltr">
              @{partner.username} {partner.country && <span aria-hidden="true">{flag(partner.country)}</span>}
            </span>
            <span className={cn("inline-block rounded-full px-2 text-xs font-bold", s.chip)}>{s.emoji} {tm(`${mode}Title`)}</span>
          </span>
        </button>
        <button
          type="button" onClick={onKeep} disabled={iKept} aria-pressed={iKept}
          className={cn(
            "rounded-full border-2 px-3.5 py-1.5 font-display text-sm font-extrabold transition active:scale-95",
            iKept ? "border-mint bg-mint text-white" : "border-mint bg-surface text-mint-ink hover:bg-mint/10",
            partnerKept && !iKept && "animate-bounce-soft",
          )}
        >
          {iKept ? `✓ ${t("kept")}` : `💛 ${t("keep")}`}
        </button>
        <button type="button" onClick={onNext} className="rounded-full bg-espresso px-3.5 py-2 font-display text-sm font-extrabold text-cream transition hover:bg-cocoa active:scale-95">
          {t("next")} <span className="inline-block rtl:rotate-180" aria-hidden="true">→</span>
        </button>
      </div>
      {partnerKept && !iKept ? (
        <div className="flex items-center justify-center gap-3 border-t-2 border-rose bg-rose-tint px-4 py-2 text-sm font-bold text-rose-ink">
          <span>{t("partnerWantsKeep", { name: `@${partner.username}` })}</span>
          <button type="button" onClick={onKeep} className="rounded-full bg-rose px-3 py-1 text-white">{t("keepIt")}</button>
        </div>
      ) : iKept ? (
        <p className="border-t-2 border-solid border-mint bg-mint/10 px-4 py-1.5 text-center text-xs font-bold text-mint-ink">
          ✓ {t("keepWaiting", { name: `@${partner.username}` })}
        </p>
      ) : (
        <p className="border-t-2 border-dashed border-sand bg-cream px-4 py-1.5 text-center text-xs font-semibold text-cocoa">
          🔒 {t("ephemeralNote")}
        </p>
      )}
    </header>
  );
}

export function MatchedCard({ partner, mine, mode }: { partner: PublicProfile; mine: string[]; mode: Mode }) {
  const t = useTranslations("chat");
  const ti = useTranslations("interests");
  const shared = partner.interests.filter((i) => mine.includes(i));
  return (
    <div className={cn("mx-auto my-4 flex max-w-xs animate-pop-in flex-col items-center rounded-card p-5 text-center", modeStyle[mode].tint)}>
      <Avatar emoji={partner.avatar_emoji} color={partner.avatar_color} size="lg" />
      <p className="mt-2 text-sm font-semibold text-cocoa">{t("matchedWith")}</p>
      <p className="font-display text-xl font-black" dir="ltr">@{partner.username}</p>
      {partner.bio && <p dir="auto" className="mt-1 text-sm text-espresso">{partner.bio}</p>}
      {shared.length > 0 && (
        <div className="mt-3">
          <p className="text-xs font-bold text-cocoa">{t("sharedInterests")}</p>
          <ul className="mt-1 flex flex-wrap justify-center gap-1.5">
            {shared.map((i) => (
              <li key={i} className="rounded-full bg-coral px-2.5 py-0.5 text-xs font-bold text-white">{ti(i)}</li>
            ))}
          </ul>
        </div>
      )}
      <p className="mt-3 text-sm text-cocoa">{t("sayHi")}</p>
    </div>
  );
}

// ─────────────────────────────────────────────── messages

export function Bubble({
  msg, mine, mode, replyTo, partnerName, selected, onSelect, onReact, onReply, onRetry, myId,
}: {
  msg: UiMsg; mine: boolean; mode: Mode; replyTo?: UiMsg; partnerName: string; selected: boolean; myId: string;
  onSelect: () => void; onReact: (emoji: string | null) => void; onReply: () => void; onRetry: () => void;
}) {
  const t = useTranslations("chat");
  const format = useFormatter();
  const time = format.dateTime(new Date(msg.at), { hour: "numeric", minute: "2-digit" });
  const reactions = Object.entries(msg.reactions ?? {});
  const myReaction = msg.reactions?.[myId] ?? null;

  if (msg.kind === "icebreaker") {
    return (
      <div className="my-2 flex justify-center">
        <div className={cn("max-w-[85%] animate-pop-in rounded-card border-2 border-dashed px-4 py-3 text-center", modeStyle[mode].tint, "border-sand")}>
          <p className="text-xs font-black uppercase tracking-wide text-cocoa">🎲 {t("icebreaker")}</p>
          <p className="mt-1 font-display text-lg font-extrabold">{t(`icebreakers.${mode}.${msg.key}`)}</p>
        </div>
      </div>
    );
  }

  return (
    <div className={cn("flex flex-col", mine ? "items-end" : "items-start")}>
      {selected && msg.status === undefined && (
        <div className="mb-1 flex animate-pop-in items-center gap-1 rounded-full bg-surface p-1 shadow-lift" role="toolbar">
          {REACTION_EMOJIS.map((e) => (
            <button
              key={e} type="button" onClick={() => onReact(myReaction === e ? null : e)} aria-pressed={myReaction === e}
              className={cn("flex h-9 w-9 items-center justify-center rounded-full text-xl transition hover:scale-110", myReaction === e && "bg-coral/20")}
            >
              {e}
            </button>
          ))}
          <button type="button" onClick={onReply} className="ms-1 rounded-full px-3 py-1.5 text-sm font-bold text-cocoa hover:bg-sand/60">
            ↩ {t("reply")}
          </button>
        </div>
      )}
      <button
        type="button"
        onClick={msg.status === "failed" ? onRetry : onSelect}
        className={cn(
          "max-w-[80%] animate-pop-in whitespace-pre-wrap break-words rounded-3xl px-4 py-2.5 text-start text-[15px] leading-snug shadow-sm",
          mine ? "rounded-ee-md bg-coral text-white" : "rounded-es-md border border-sand bg-white text-espresso",
          msg.status === "sending" && "opacity-70",
          msg.status === "failed" && "bg-brick/80",
        )}
      >
        {replyTo && (
          <span className={cn("mb-1.5 block rounded-xl border-s-4 px-2.5 py-1 text-xs", mine ? "border-white/70 bg-white/20" : "border-coral bg-cream")}>
            <span className="block font-bold">{replyTo.senderId === myId ? t("you") : partnerName}</span>
            <span dir="auto" className="line-clamp-2 opacity-90">{replyTo.body ?? "🎲"}</span>
          </span>
        )}
        {/* dir=auto: each message takes the direction of its own text (Arabic in an English UI and vice versa) */}
        <span dir="auto" className="block">{msg.body}</span>
      </button>
      {reactions.length > 0 && (
        <span className={cn("-mt-2 flex gap-0.5 rounded-full border border-sand bg-surface px-1.5 py-0.5 text-sm shadow-sm", mine ? "me-3" : "ms-3")}>
          {reactions.map(([u, e]) => <span key={u}>{e}</span>)}
        </span>
      )}
      <span className="mt-0.5 px-2 text-[11px] text-cocoa">
        {msg.status === "failed" ? t("sendFailed") : time}
      </span>
    </div>
  );
}

export function TypingBubble({ name }: { name: string }) {
  const t = useTranslations("chat");
  return (
    <div className="flex items-center gap-2" aria-live="polite">
      <span className="flex gap-1 rounded-3xl rounded-es-md border border-sand bg-white px-4 py-3">
        {[0, 1, 2].map((i) => (
          <span key={i} className="h-2 w-2 animate-bounce rounded-full bg-cocoa/60" style={{ animationDelay: `${i * 0.15}s` }} />
        ))}
      </span>
      <span className="sr-only">{t("typing", { name })}</span>
    </div>
  );
}

// ─────────────────────────────────────────────── overlays

export function ConfirmLeave({ onConfirm, onCancel }: { onConfirm: () => void; onCancel: () => void }) {
  const t = useTranslations("chat");
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-espresso/40 p-4 sm:items-center" role="dialog" aria-modal="true" aria-labelledby="leave-title">
      <div className="w-full max-w-sm animate-pop-in rounded-card bg-surface p-6 text-center shadow-lift">
        <div className="text-5xl" aria-hidden="true">🫥</div>
        <h2 id="leave-title" className="mt-2 font-display text-2xl font-black">{t("leaveTitle")}</h2>
        <p className="mt-2 text-cocoa">{t("leaveBody")}</p>
        <div className="mt-6 flex flex-col gap-2">
          <button type="button" onClick={onCancel} className={cn(btn.primary, "w-full")} autoFocus>{t("stay")}</button>
          <button type="button" onClick={onConfirm} className={cn(btn.secondary, "w-full text-brick-ink")}>{t("leaveConfirm")}</button>
        </div>
      </div>
    </div>
  );
}

export function ProfileSheet({ partner, mine, onClose }: { partner: PublicProfile; mine: string[]; onClose: () => void }) {
  const t = useTranslations("chat");
  const ti = useTranslations("interests");
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-espresso/40" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="pb-safe w-full max-w-md animate-pop-in rounded-t-[2rem] bg-surface p-6 text-center shadow-lift" onClick={(e) => e.stopPropagation()}>
        <span className="mx-auto mb-4 block h-1.5 w-12 rounded-full bg-sand" />
        <Avatar emoji={partner.avatar_emoji} color={partner.avatar_color} size="xl" />
        <p className="mt-3 font-display text-2xl font-black" dir="ltr">@{partner.username}</p>
        {partner.country && <p className="font-semibold text-cocoa">{flag(partner.country)}</p>}
        {partner.bio && <p dir="auto" className="mx-auto mt-2 max-w-xs">{partner.bio}</p>}
        {partner.interests.length > 0 && (
          <ul className="mt-4 flex flex-wrap justify-center gap-2">
            {partner.interests.map((i) => (
              <li key={i} className={cn("rounded-full px-3 py-1 text-sm font-semibold", mine.includes(i) ? "bg-coral text-white" : "bg-sand/60 text-espresso")}>
                {ti(i)}
              </li>
            ))}
          </ul>
        )}
        <button type="button" onClick={onClose} className={cn(btn.secondary, "mt-6 w-full")}>{t("close")}</button>
      </div>
    </div>
  );
}

export function EndedCard({
  text, onFindNew, onChangeMode, retained = false, keepSlot,
}: { text: string; onFindNew: () => void; onChangeMode: () => void; retained?: boolean; keepSlot?: React.ReactNode }) {
  const t = useTranslations("chat");
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
      <div className="text-7xl" aria-hidden="true">👋</div>
      <h1 className="mt-4 font-display text-3xl font-black">{t("endedTitle")}</h1>
      <p className="mt-2 text-lg text-espresso">{text}</p>
      <p className="mt-1 text-sm text-cocoa">🔒 {retained ? t("retainedNote") : t("deletedNote")}</p>
      {keepSlot}
      <button type="button" onClick={onFindNew} className={cn(btn.primary, "mt-8 w-full max-w-xs py-4")}>{t("findNew")}</button>
      <button type="button" onClick={onChangeMode} className={cn(btn.ghost, "mt-2")}>{t("changeMode")}</button>
    </div>
  );
}
