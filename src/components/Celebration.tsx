"use client";
import { LogoMark } from "@/components/Logo";

const COLORS = ["var(--color-coral)", "var(--color-sunshine)", "var(--color-mint)", "var(--color-rose)", "var(--color-tangerine)"];

/** Lightweight CSS confetti (no library). Deterministic so it renders the same everywhere. */
export function Confetti({ pieces = 48 }: { pieces?: number }) {
  return (
    <div className="pointer-events-none fixed inset-0 z-[60] overflow-hidden" aria-hidden="true">
      {Array.from({ length: pieces }, (_, i) => {
        const left = (i * 37) % 100;
        const delay = ((i * 53) % 900) / 1000;
        const dur = 2.2 + ((i * 29) % 140) / 100;
        const size = 7 + ((i * 17) % 7);
        return (
          <span
            key={i}
            className="absolute top-0 block rounded-sm"
            style={{
              left: `${left}%`,
              width: size,
              height: size * (i % 3 === 0 ? 2.2 : 1),
              background: COLORS[i % COLORS.length],
              borderRadius: i % 4 === 0 ? "9999px" : undefined,
              animation: `confetti-fall ${dur}s cubic-bezier(.25,.6,.45,1) ${delay}s both`,
              ["--drift" as string]: `${((i * 41) % 120) - 60}px`,
            }}
          />
        );
      })}
    </div>
  );
}

/** Animated heart logo used for the "FoundYou! 🎉" moment. */
export function PoppingHeart() {
  return (
    <div className="mx-auto h-32 w-32" style={{ animation: "heart-pop .6s cubic-bezier(.2,.9,.3,1.3) both" }}>
      <LogoMark className="h-32 w-32 drop-shadow-lg" />
    </div>
  );
}
