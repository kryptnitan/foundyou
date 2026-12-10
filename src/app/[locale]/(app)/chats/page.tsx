import { getTranslations, setRequestLocale } from "next-intl/server";
import { btn, input } from "@/components/ui/styles";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";

export async function generateMetadata() {
  const t = await getTranslations("chats");
  return { title: t("title") };
}

/** M1: empty state. M3 fills this with kept connections + search. */
export default async function ChatsPage({ params }: { params: Promise<{ locale: string }> }) {
  setRequestLocale((await params).locale);
  const t = await getTranslations("chats");
  return (
    <main>
      <h1 className="py-5 font-display text-3xl font-black">{t("title")}</h1>
      <div className="relative">
        <span className="pointer-events-none absolute inset-y-0 start-4 flex items-center text-cocoa" aria-hidden="true">🔍</span>
        <input type="search" placeholder={t("searchPlaceholder")} aria-label={t("searchPlaceholder")} className={cn(input, "ps-11")} disabled />
      </div>
      <section className="mt-16 flex flex-col items-center text-center">
        <div className="relative mb-5 flex h-28 w-28 items-center justify-center rounded-full bg-sunshine-tint text-6xl" aria-hidden="true">
          🫶
          <span className="absolute -end-1 top-1 rotate-12 text-3xl">✨</span>
        </div>
        <h2 className="font-display text-2xl font-black">{t("emptyTitle")}</h2>
        <p className="mt-2 max-w-xs text-cocoa">{t("emptyBody")}</p>
        <Link href="/match" className={cn(btn.primary, "mt-6")}>{t("emptyCta")}</Link>
      </section>
    </main>
  );
}
