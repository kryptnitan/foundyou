"use client";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { cn } from "@/lib/cn";
import type { FeatureFlag } from "@/lib/admin-types";
import { adminApi } from "./api";

/** Features that exist in the app today; the rest are switches for later milestones. */
const BUILT = new Set<string>([]);

export function FlagsPanel({ initial }: { initial: FeatureFlag[] }) {
  const t = useTranslations("admin");
  const [flags, setFlags] = useState(initial);
  async function toggle(key: string, enabled: boolean) {
    setFlags((f) => f.map((x) => (x.key === key ? { ...x, enabled } : x)));
    await adminApi.call("setFlag", { key, enabled }).catch(() => setFlags((f) => f.map((x) => (x.key === key ? { ...x, enabled: !enabled } : x))));
  }
  return (
    <ul className="mt-3 divide-y divide-sand">
      {flags.map((f) => {
        const ready = BUILT.has(f.key);
        const name = t.has(`flag_${f.key}`) ? t(`flag_${f.key}`) : f.key;
        return (
          <li key={f.key} className="flex items-center justify-between gap-3 py-3">
            <span>
              <span className="font-semibold">{name}</span>
              {!ready && <span className="ms-2 rounded-full bg-sand/70 px-2 py-0.5 text-xs font-bold text-cocoa">{t("comingLater")}</span>}
            </span>
            <button
              type="button" role="switch" aria-checked={f.enabled} aria-label={name} disabled={!ready}
              onClick={() => void toggle(f.key, !f.enabled)}
              className={cn("relative h-7 w-12 rounded-full transition disabled:opacity-40", f.enabled ? "bg-mint" : "bg-sand")}
            >
              <span className={cn("absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all", f.enabled ? "start-6" : "start-1")} />
            </button>
          </li>
        );
      })}
    </ul>
  );
}
