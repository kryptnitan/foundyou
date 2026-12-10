import type { Mode } from "@/lib/constants";

export const modeStyle: Record<Mode, { emoji: string; ring: string; tint: string; ink: string; solid: string; chip: string }> = {
  friends: { emoji: "🌻", ring: "bg-sunshine", tint: "bg-sunshine-tint", ink: "text-espresso", solid: "bg-sunshine text-espresso", chip: "bg-sunshine-tint text-espresso" },
  dating: { emoji: "💗", ring: "bg-rose", tint: "bg-rose-tint", ink: "text-rose-ink", solid: "bg-rose text-white", chip: "bg-rose-tint text-rose-ink" },
  talk: { emoji: "💬", ring: "bg-sky", tint: "bg-sky-tint", ink: "text-sky-ink", solid: "bg-sky text-white", chip: "bg-sky-tint text-sky-ink" },
};
