"use client";
import { useState } from "react";
import { cn } from "@/lib/cn";

/** Multi-select chips; submits a comma-separated hidden input named `name`. */
export function ChipPicker({
  name, options, initial, max, labelFor, accent = "coral",
}: {
  name: string; options: readonly string[]; initial: string[]; max: number;
  labelFor: (o: string) => string; accent?: "coral" | "sky" | "rose";
}) {
  const [selected, setSelected] = useState<string[]>(initial);
  const full = selected.length >= max;
  const on = { coral: "border-coral bg-coral text-white", sky: "border-sky bg-sky-tint text-sky-ink", rose: "border-rose bg-rose-tint text-rose-ink" }[accent];

  return (
    <div>
      <input type="hidden" name={name} value={selected.join(",")} />
      <div className="flex flex-wrap gap-2">
        {options.map((o) => {
          const active = selected.includes(o);
          return (
            <button
              key={o}
              type="button"
              aria-pressed={active}
              disabled={!active && full}
              onClick={() => setSelected((s) => (active ? s.filter((x) => x !== o) : [...s, o]))}
              className={cn(
                "rounded-full border-2 px-3.5 py-1.5 text-sm font-semibold transition active:scale-95",
                active ? on : "border-sand bg-white text-espresso hover:border-tangerine",
                !active && full && "opacity-40",
              )}
            >
              {labelFor(o)}
            </button>
          );
        })}
      </div>
    </div>
  );
}
