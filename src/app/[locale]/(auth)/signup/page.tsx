import { getTranslations, setRequestLocale } from "next-intl/server";
import { GoogleButton } from "@/components/forms/GoogleButton";
import { SignupForm } from "@/components/forms/SignupForm";
import { LegalLinks } from "@/components/LegalLinks";
import { Link } from "@/i18n/navigation";

export async function generateMetadata() {
  const t = await getTranslations("auth");
  return { title: t("signupTitle") };
}

export default async function SignupPage({ params }: { params: Promise<{ locale: string }> }) {
  setRequestLocale((await params).locale);
  const t = await getTranslations("auth");
  return (
    <section className="mt-4">
      <h1 className="font-display text-3xl font-black">{t("signupTitle")}</h1>
      <p className="mb-6 mt-1 text-cocoa">{t("signupBody")}</p>
      <GoogleButton />
      <SignupForm />
      <LegalLinks className="mt-3 text-center text-xs text-cocoa" />
      <p className="mt-6 text-center text-cocoa">
        {t("haveAccount")}{" "}
        <Link href="/login" className="font-bold text-coral-ink underline-offset-4 hover:underline">{t("loginCta")}</Link>
      </p>
    </section>
  );
}
