import { cn } from "@/lib/cn";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <path fill="var(--color-coral)" d="M24 10.5c8.3 0 15 6.7 15 15 0 4.3-1.8 8.2-4.7 10.9L32 56 12.6 36.5C10.4 33.9 9 30.7 9 27.2V25.5c0-8.3 6.7-15 15-15z" />
      <path fill="var(--color-tangerine)" fillOpacity="0.92" d="M40 10.5c-8.3 0-15 6.7-15 15 0 4.3 1.8 8.2 4.7 10.9L32 56l19.4-19.5c2.2-2.6 3.6-5.8 3.6-9.3v-1.7c0-8.3-6.7-15-15-15z" />
      <circle cx="22.5" cy="26" r="2.6" fill="var(--color-surface)" />
      <circle cx="32" cy="26" r="2.6" fill="var(--color-surface)" />
      <circle cx="41.5" cy="26" r="2.6" fill="var(--color-surface)" />
    </svg>
  );
}

/** "FoundYou" wordmark — "You" in coral. Always LTR, even in Arabic. */
export function Wordmark({ size = "md", className }: { size?: "sm" | "md" | "lg"; className?: string }) {
  const text = { sm: "text-xl", md: "text-2xl", lg: "text-4xl" }[size];
  const mark = { sm: "h-7 w-7", md: "h-9 w-9", lg: "h-14 w-14" }[size];
  return (
    <span dir="ltr" className={cn("inline-flex items-center gap-1.5", className)}>
      <LogoMark className={mark} />
      <span className={cn("font-display font-black tracking-tight", text)}>
        <span className="text-espresso">Found</span>
        <span className="text-coral">You</span>
      </span>
    </span>
  );
}
