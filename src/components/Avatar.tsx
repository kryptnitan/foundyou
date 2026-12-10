import { cn } from "@/lib/cn";
import type { AvatarColor } from "@/lib/constants";

const bg: Record<AvatarColor, string> = {
  sunshine: "bg-sunshine-tint ring-sunshine",
  rose: "bg-rose-tint ring-rose",
  sky: "bg-sky-tint ring-sky",
  mint: "bg-mint/15 ring-mint",
  coral: "bg-coral/15 ring-coral",
  tangerine: "bg-tangerine/20 ring-tangerine",
};

export function Avatar({
  emoji, color, size = "md", className,
}: { emoji: string; color: AvatarColor; size?: "sm" | "md" | "lg" | "xl"; className?: string }) {
  const s = { sm: "h-10 w-10 text-xl", md: "h-14 w-14 text-3xl", lg: "h-20 w-20 text-4xl", xl: "h-28 w-28 text-6xl" }[size];
  return (
    <span className={cn("inline-flex shrink-0 select-none items-center justify-center rounded-full ring-2", bg[color], s, className)}>
      <span aria-hidden="true">{emoji}</span>
    </span>
  );
}
