import { cn } from "@/lib/cn";

/**
 * Country flag as a small image. Emoji flags don't render on Windows (they show "NG"),
 * so we use flagcdn's SVGs everywhere. Decorative: the country name is always shown or labelled nearby.
 */
export function Flag({ code, className }: { code: string; className?: string }) {
  if (!/^[A-Za-z]{2}$/.test(code)) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`https://flagcdn.com/${code.toLowerCase()}.svg`}
      alt=""
      aria-hidden="true"
      width={20}
      height={15}
      loading="lazy"
      className={cn("inline-block h-[0.85em] w-auto shrink-0 rounded-[2px] align-[-0.05em] shadow-[0_0_0_1px_rgba(0,0,0,0.08)]", className)}
    />
  );
}
