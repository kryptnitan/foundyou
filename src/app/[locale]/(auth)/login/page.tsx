import { getTranslations, setRequestLocale } from "next-intl/server";
import { GoogleButton } from "@/components/forms/GoogleButton";
import { LoginForm } from "@/components/forms/LoginForm";
import { Link } from "@/i18n/navigation";

export async function generateMetadata() {
  const t = await getTranslations("auth");
  return { title: t("loginTitle") };
}

export default async function LoginPage({ params }: { params: Promise<{ locale: string }> }) {
  setRequestLocale((await params).locale);
  const t = await getTranslations("auth");
  return (
    <section className="mt-4">
      <h1 className="mb-6 font-display text-3xl font-black">{t("loginTitle")}</h1>
      <GoogleButton />
      <LoginForm />
      <p className="mt-6 text-center text-cocoa">
        {t("noAccount")}{" "}
        <Link href="/signup" className="font-bold text-coral-ink underline-offset-4 hover:underline">{t("signupCta")}</Link>
      </p>
    </section>
  );
}
