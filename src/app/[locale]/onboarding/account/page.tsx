import { getTranslations, setRequestLocale } from "next-intl/server";
import { OnboardingAccountForm } from "@/components/forms/OnboardingAccountForm";
import { redirect } from "@/i18n/navigation";
import { getViewer } from "@/server/backend";

/** Reached by Google sign-ins that don't have a FoundYou profile yet. */
export default async function OnboardingAccount({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { user, profile } = await getViewer();
  if (!user) redirect({ href: "/login", locale });
  if (profile) redirect({ href: "/match", locale });
  const t = await getTranslations("onboarding");
  return (
    <section className="mt-4">
      <h1 className="font-display text-3xl font-black">{t("accountTitle")}</h1>
      <p className="mb-6 mt-1 text-cocoa">{t("accountBody")}</p>
      <OnboardingAccountForm />
    </section>
  );
}
