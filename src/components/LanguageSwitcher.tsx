"use client";
import { useLocale, useTranslations } from "next-intl";
import { useTransition } from "react";
import { usePathname, useRouter } from "@/i18n/navigation";
import { localeNames, locales, type Locale } from "@/i18n/routing";
import { cn } from "@/lib/cn";

export function LanguageSwitcher({ className }: { className?: string }) {
  const t = useTranslations("common");
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const [pending, start] = useTransition();
  return (
    <label className={cn("inline-flex items-center gap-2 text-sm font-semibold text-cocoa", className)}>
      <span aria-hidden="true">🌐</span>
      <span className="sr-only">{t("language")}</span>
      <select
        value={locale}
        disabled={pending}
        onChange={(e) => start(() => router.replace(pathname, { locale: e.target.value as Locale }))}
        className="cursor-pointer rounded-full border-2 border-sand bg-surface px-3 py-1.5 text-espresso focus:border-coral focus:outline-none"
      >
        {locales.map((l) => (
          <option key={l} value={l}>{localeNames[l]}</option>
        ))}
      </select>
    </label>
  );
}
