import { getTranslations, setRequestLocale } from "next-intl/server";
import { ProfileForm } from "@/components/forms/ProfileForm";
import { btn } from "@/components/ui/styles";
import { Link, redirect } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { localizedCountries } from "@/lib/flag";
import { getViewer } from "@/server/backend";

export default async function OnboardingProfile({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { user, profile } = await getViewer();
  if (!user) redirect({ href: "/login", locale });
  if (!profile) redirect({ href: "/onboarding/account", locale });
  const t = await getTranslations("onboarding");
  const tc = await getTranslations("common");
  return (
    <section className="mt-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-black">{t("profileTitle")}</h1>
          <p className="mb-6 mt-1 text-cocoa">{t("profileBody")}</p>
        </div>
        <Link href="/match" className={cn(btn.ghost, "shrink-0 text-sm")}>{tc("skip")}</Link>
      </div>
      <ProfileForm profile={profile!} variant="onboarding" usernameAvailableAt={null} countries={localizedCountries(locale)} />
    </section>
  );
}
