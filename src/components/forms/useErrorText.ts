"use client";
import { useTranslations } from "next-intl";

/** Turns a server error code into translated text. */
export function useErrorText() {
  const t = useTranslations("auth.errors");
  return (code?: string) => (code ? (t.has(code) ? t(code) : t("generic")) : undefined);
}
