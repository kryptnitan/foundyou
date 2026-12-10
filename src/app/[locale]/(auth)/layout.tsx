import { setRequestLocale } from "next-intl/server";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { Wordmark } from "@/components/Logo";
import { Link, redirect } from "@/i18n/navigation";
import { getViewer } from "@/server/backend";

export default async function AuthLayout({
  children, params,
}: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { user } = await getViewer();
  if (user) redirect({ href: "/match", locale });
  return (
    <main className="pt-safe mx-auto flex min-h-dvh max-w-md flex-col px-5 pb-10">
      <header className="flex items-center justify-between py-4">
        <Link href="/" aria-label="FoundYou"><Wordmark size="sm" /></Link>
        <LanguageSwitcher />
      </header>
      {children}
    </main>
  );
}
