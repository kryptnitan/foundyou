/** Shared class recipes so every screen feels like the same app. */
export const btn = {
  primary:
    "inline-flex items-center justify-center gap-2 rounded-full bg-coral px-6 py-3.5 font-display text-lg font-extrabold text-white shadow-soft transition hover:bg-coral-hover active:scale-[0.98] disabled:opacity-60",
  secondary:
    "inline-flex items-center justify-center gap-2 rounded-full border-2 border-sand bg-surface px-6 py-3 font-display font-bold text-espresso transition hover:border-tangerine active:scale-[0.98]",
  ghost: "inline-flex items-center justify-center gap-2 rounded-full px-4 py-2 font-semibold text-cocoa transition hover:bg-sand/60",
};
export const card = "rounded-card bg-surface shadow-soft";
export const input =
  "w-full rounded-2xl border-2 border-sand bg-white px-4 py-3 text-base text-espresso placeholder:text-cocoa/60 transition focus:border-coral focus:outline-none";
export const label = "mb-1.5 block font-display text-sm font-bold text-espresso";
export const hint = "mt-1.5 text-sm text-cocoa";
