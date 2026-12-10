"use client";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { btn } from "@/components/ui/styles";
import { cn } from "@/lib/cn";
import { MODES, type Mode } from "@/lib/constants";
import { setModeAction } from "@/server/actions/profile";

const style: Record<Mode, { emoji: string; on: string; tint: string; ink: string }> = {
  friends: { emoji: "🌻", on: "border-sunshine", tint: "bg-sunshine-tint", ink: "text-espresso" },
  dating: { emoji: "💗", on: "border-rose", tint: "bg-rose-tint", ink: "text-rose-ink" },
  talk: { emoji: "💬", on: "border-sky", tint: "bg-sky-tint", ink: "text-sky-ink" },
};

export function ModePicker({ initial }: { initial: Mode }) {
  const t = useTranslations("match");
  const [mode, setMode] = useState<Mode>(initial);
  const [toast, setToast] = useState(false);
  const [, start] = useTransition();

  function choose(m: Mode) {
    setMode(m);
    start(() => void setModeAction(m));
  }

  return (
    <div className="flex flex-col gap-3">
      <div role="radiogroup" aria-label={t("title")} className="flex flex-col gap-3">
        {MODES.map((m) => {
          const s = style[m];
          const active = mode === m;
          return (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => choose(m)}
              className={cn(
                "flex items-center gap-4 rounded-card border-3 p-4 text-start shadow-soft transition active:scale-[0.98]",
                active ? cn(s.on, s.tint, "shadow-lift") : "border-transparent bg-surface hover:border-sand",
              )}
            >
              <span className={cn("flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl text-3xl", active ? "bg-surface" : s.tint)} aria-hidden="true">
                {s.emoji}
              </span>
              <span className="flex-1">
                <span className={cn("block font-display text-xl font-black", active ? s.ink : "text-espresso")}>{t(`${m}Title`)}</span>
                <span className="block text-cocoa">{t(`${m}Desc`)}</span>
              </span>
              <span
                className={cn("flex h-6 w-6 items-center justify-center rounded-full border-2 transition", active ? "border-espresso bg-espresso" : "border-sand")}
                aria-hidden="true"
              >
                {active && <span className="h-2 w-2 rounded-full bg-cream" />}
              </span>
            </button>
          );
        })}
      </div>

      <button type="button" onClick={() => setToast(true)} className={cn(btn.primary, "mt-4 w-full py-5 text-xl")}>
        {t("findCta")}
      </button>
      <p className="text-center text-sm text-cocoa">🔒 {t("keepNote")}</p>

      {toast && (
        <div role="status" className="animate-pop-in fixed inset-x-4 bottom-28 z-40 mx-auto max-w-sm rounded-2xl bg-espresso px-4 py-3 text-center text-sm font-semibold text-cream shadow-lift">
          {t("comingSoon")}
          <button type="button" onClick={() => setToast(false)} className="ms-3 font-bold text-tangerine">✕</button>
        </div>
      )}
    </div>
  );
}
