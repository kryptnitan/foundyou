import { getTranslations, setRequestLocale } from "next-intl/server";
import { FlagsPanel } from "@/components/admin/FlagsPanel";
import { backend } from "@/server/backend";
import { matchStore } from "@/server/match";

export default async function AdminSettings({ params }: { params: Promise<{ locale: string }> }) {
  setRequestLocale((await params).locale);
  const t = await getTranslations("admin");
  const [flags, store] = await Promise.all([backend().listFlags(), matchStore()]);
  const db = backend().kind === "supabase" ? t("supabase") : t("demo");
  const engine = store.kind === "redis" ? (process.env.UPSTASH_REDIS_REST_URL ? t("upstash") : t("redis")) : t("memory");
  const version = (process.env.VERCEL_GIT_COMMIT_SHA ?? "local").slice(0, 7);
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section className="rounded-card bg-surface p-5 shadow-soft">
        <h2 className="font-display text-lg font-black">{t("flagsTitle")}</h2>
        <p className="text-sm text-cocoa">{t("flagsBody")}</p>
        <FlagsPanel initial={flags} />
      </section>
      <section className="rounded-card bg-surface p-5 shadow-soft">
        <h2 className="font-display text-lg font-black">{t("systemTitle")}</h2>
        <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
          <dt className="text-cocoa">{t("dataStore")}</dt><dd className="font-semibold">{db}</dd>
          <dt className="text-cocoa">{t("matchStore")}</dt><dd className="font-semibold">{engine}</dd>
          <dt className="text-cocoa">{t("version")}</dt><dd className="font-mono font-semibold">{version}</dd>
        </dl>
        <p className="mt-4 text-sm text-cocoa">{t("adminsHint")}</p>
        <p className="mt-2 text-xs text-cocoa">🔒 {t("privacyNote")}</p>
      </section>
    </div>
  );
}
