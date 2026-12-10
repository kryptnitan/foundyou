import { setRequestLocale } from "next-intl/server";
import { Wordmark } from "@/components/Logo";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";

export default async function OnboardingLayout({
  children, params,
}: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  setRequestLocale((await params).locale);
  return (
    <main className="pt-safe mx-auto flex min-h-dvh max-w-md flex-col px-5 pb-10">
      <header className="flex items-center justify-between py-4">
        <Wordmark size="sm" />
        <LanguageSwitcher />
      </header>
      {children}
    </main>
  );
}
