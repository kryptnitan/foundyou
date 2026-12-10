import { defineRouting } from "next-intl/routing";

export const locales = ["en", "fr", "es", "pt", "ar", "hi"] as const;
export type Locale = (typeof locales)[number];
export const rtlLocales: readonly Locale[] = ["ar"];

/** Native names, shown in the language switcher. */
export const localeNames: Record<Locale, string> = {
  en: "English",
  fr: "Français",
  es: "Español",
  pt: "Português",
  ar: "العربية",
  hi: "हिन्दी",
};

export const routing = defineRouting({
  locales,
  defaultLocale: "en",
  localePrefix: "as-needed",
});

export function isRtl(locale: string) {
  return rtlLocales.includes(locale as Locale);
}
