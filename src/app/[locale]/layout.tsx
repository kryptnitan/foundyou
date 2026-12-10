import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { NextIntlClientProvider, hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { DemoBanner } from "@/components/DemoBanner";
import { UpdatePrompt } from "@/components/UpdatePrompt";
import { isRtl, routing } from "@/i18n/routing";
import { isDemoMode } from "@/server/env";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "common" });
  return {
    title: { default: `FoundYou — ${t("tagline")}`, template: "%s · FoundYou" },
    description: t("tagline"),
    applicationName: "FoundYou",
    appleWebApp: { capable: true, title: "FoundYou", statusBarStyle: "default" },
  };
}

export const viewport: Viewport = {
  themeColor: "#FDF6E6",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default async function LocaleLayout({
  children, params,
}: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);

  return (
    <html lang={locale} dir={isRtl(locale) ? "rtl" : "ltr"}>
      <body className="min-h-dvh">
        <NextIntlClientProvider>
          {isDemoMode() && <DemoBanner />}
          {children}
          <UpdatePrompt />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
