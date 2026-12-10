"use client";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

/** Shows "new version" when a newer build is deployed while this tab is open. */
export function UpdatePrompt() {
  const t = useTranslations("common");
  const [stale, setStale] = useState(false);
  useEffect(() => {
    const mine = process.env.NEXT_PUBLIC_BUILD_ID;
    const check = () =>
      fetch("/api/version", { cache: "no-store" })
        .then((r) => r.json())
        .then((j: { build?: string }) => j.build && mine && j.build !== mine && setStale(true))
        .catch(() => {});
    const iv = setInterval(check, 5 * 60_000);
    const onFocus = () => document.visibilityState === "visible" && check();
    document.addEventListener("visibilitychange", onFocus);
    return () => {
      clearInterval(iv);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, []);
  if (!stale) return null;
  return (
    <div role="status" className="fixed inset-x-3 top-3 z-[70] mx-auto flex max-w-md animate-pop-in items-center gap-3 rounded-2xl bg-espresso px-4 py-3 text-sm text-cream shadow-lift">
      <span className="flex-1 font-semibold">✨ {t("newVersion")}</span>
      <button type="button" onClick={() => location.reload()} className="rounded-full bg-coral px-3 py-1.5 font-bold text-white">{t("refresh")}</button>
    </div>
  );
}
