import { getTranslations, setRequestLocale } from "next-intl/server";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { LegalLinks } from "@/components/LegalLinks";
import { LogoMark, Wordmark } from "@/components/Logo";
import { btn, card } from "@/components/ui/styles";
import { Link, redirect } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { getViewer } from "@/server/backend";

export default async function Landing({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { user } = await getViewer();
  if (user) redirect({ href: "/match", locale });
  const t = await getTranslations("landing");

  const features = [
    { title: t("f1Title"), body: t("f1Body"), emoji: "🎲", tint: "bg-sunshine-tint" },
    { title: t("f2Title"), body: t("f2Body"), emoji: "💌", tint: "bg-rose-tint" },
    { title: t("f3Title"), body: t("f3Body"), emoji: "🛡️", tint: "bg-sky-tint" },
  ];

  return (
    <main className="pt-safe mx-auto flex min-h-dvh max-w-md flex-col px-5 pb-10">
      <header className="flex items-center justify-between py-4">
        <Wordmark size="sm" />
        <LanguageSwitcher />
      </header>

      <section className="relative mt-6 text-center">
        <div className="relative mx-auto mb-6 h-36 w-36">
          <span className="absolute inset-4 animate-pulse-ring rounded-full bg-coral/25" />
          <LogoMark className="relative h-36 w-36 animate-bounce-soft drop-shadow-sm" />
        </div>
        <h1 className="font-display text-4xl font-black leading-tight text-espresso">{t("heroTitle")}</h1>
        <p className="mt-4 text-lg leading-relaxed text-cocoa">{t("heroBody")}</p>
        <span className="mt-4 inline-block rounded-full bg-espresso px-3 py-1 text-xs font-bold text-cream">{t("adultsOnly")}</span>
      </section>

      <div className="mt-8 flex flex-col gap-3">
        <Link href="/signup" className={cn(btn.primary, "w-full")}>{t("ctaStart")}</Link>
        <Link href="/login" className={cn(btn.secondary, "w-full")}>{t("ctaLogin")}</Link>
      </div>

      <ul className="mt-10 flex flex-col gap-3">
        {features.map((f) => (
          <li key={f.title} className={cn(card, "flex items-start gap-4 p-4")}>
            <span className={cn("flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-2xl", f.tint)} aria-hidden="true">{f.emoji}</span>
            <div>
              <h2 className="font-display text-lg font-extrabold">{f.title}</h2>
              <p className="mt-0.5 text-cocoa">{f.body}</p>
            </div>
          </li>
        ))}
      </ul>
      <LegalLinks className="mt-8 text-center text-xs text-cocoa" />
    </main>
  );
}
