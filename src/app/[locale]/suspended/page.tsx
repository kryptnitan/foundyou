import { getTranslations, setRequestLocale } from "next-intl/server";
import { LogoMark } from "@/components/Logo";
import { btn } from "@/components/ui/styles";
import { redirect } from "@/i18n/navigation";
import { logoutAction } from "@/server/actions/auth";
import { getViewer } from "@/server/backend";

export default async function Suspended({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { profile } = await getViewer();
  if (!profile || profile.status === "active") redirect({ href: "/", locale });
  const t = await getTranslations("common");
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center px-6 text-center">
      <LogoMark className="h-20 w-20 opacity-60 grayscale" />
      <h1 className="mt-4 font-display text-3xl font-black">{t("suspendedTitle")}</h1>
      <p className="mt-2 text-cocoa">{t("suspendedBody")}</p>
      <form action={logoutAction} className="mt-8 w-full">
        <button type="submit" className={`${btn.secondary} w-full`}>{t("signOut")}</button>
      </form>
    </main>
  );
}
