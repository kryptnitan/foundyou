import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import { Avatar } from "@/components/Avatar";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { LegalLinks } from "@/components/LegalLinks";
import { btn, card } from "@/components/ui/styles";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { Flag } from "@/components/Flag";
import { LANGUAGE_NAMES } from "@/lib/constants";
import { logoutAction } from "@/server/actions/auth";
import { getViewer } from "@/server/backend";

export async function generateMetadata() {
  const t = await getTranslations("profile");
  return { title: t("title") };
}

export default async function ProfilePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { profile } = await getViewer();
  const p = profile!;
  const t = await getTranslations("profile");
  const tc = await getTranslations("common");
  const ti = await getTranslations("interests");
  const format = await getFormatter();
  const region = new Intl.DisplayNames([locale], { type: "region" });
  const langName = (c: string) => LANGUAGE_NAMES[c as keyof typeof LANGUAGE_NAMES] ?? c;

  return (
    <main>
      <h1 className="py-5 font-display text-3xl font-black">{t("title")}</h1>

      <section className={cn(card, "flex flex-col items-center p-6 text-center")}>
        <Avatar emoji={p.avatar_emoji} color={p.avatar_color} size="xl" />
        <p className="mt-3 font-display text-2xl font-black" dir="ltr">@{p.username}</p>
        {p.country && (
          <p className="mt-1 flex items-center gap-1.5 font-semibold text-cocoa"><Flag code={p.country} /> {region.of(p.country)}</p>
        )}
        <p className={cn("mt-3 max-w-xs", p.bio ? "text-espresso" : "italic text-cocoa")}>{p.bio || t("noBio")}</p>

        {p.interests.length > 0 && (
          <ul className="mt-4 flex flex-wrap justify-center gap-2">
            {p.interests.map((i) => (
              <li key={i} className="rounded-full bg-coral/15 px-3 py-1 text-sm font-semibold text-coral-ink">{ti(i)}</li>
            ))}
          </ul>
        )}
        {p.languages.length > 0 && (
          <ul className="mt-2 flex flex-wrap justify-center gap-2">
            {p.languages.map((l) => (
              <li key={l} className="rounded-full bg-sky-tint px-3 py-1 text-sm font-semibold text-sky-ink">{langName(l)}</li>
            ))}
          </ul>
        )}
        <p className="mt-4 text-xs text-cocoa">
          {t("memberSince", { date: format.dateTime(new Date(p.created_at), { month: "long", year: "numeric", timeZone: "UTC" }) })}
        </p>
        <Link href="/profile/edit" className={cn(btn.primary, "mt-5 w-full")}>✏️ {t("edit")}</Link>
      </section>

      <section className={cn(card, "mt-4 flex flex-col gap-3 p-5")}>
        <h2 className="font-display text-lg font-black">{t("account")}</h2>
        <LanguageSwitcher />
        {p.role === "admin" && (
          <Link href="/admin" className={cn(btn.secondary, "w-full")}>📊 {tc("adminDashboard")}</Link>
        )}
        <form action={logoutAction}>
          <button type="submit" className={cn(btn.secondary, "w-full text-brick-ink")}>{tc("signOut")}</button>
        </form>
      </section>
      <LegalLinks className="mt-4 text-center text-xs text-cocoa" />
    </main>
  );
}
