"use client";
import { useTranslations } from "next-intl";
import { Field } from "@/components/ui/Field";

/** DOB + 18+ consent — shared by email sign-up and Google onboarding. */
export function AgeConsentFields({ dob }: { dob?: string }) {
  const t = useTranslations("auth");
  // Latest selectable date = today minus 18 years (the server re-checks).
  const max = new Date();
  max.setFullYear(max.getFullYear() - 18);
  return (
    <>
      <Field
        label={t("dob")} name="dob" type="date" required defaultValue={dob}
        max={max.toISOString().slice(0, 10)} min="1900-01-01" hint={t("dobHint")}
      />
      <label className="flex cursor-pointer items-start gap-3 rounded-2xl bg-sunshine-tint p-4 text-sm font-semibold text-espresso">
        <input type="checkbox" name="agree" required className="mt-0.5 h-5 w-5 shrink-0 accent-coral" />
        <span>{t("agree")}</span>
      </label>
    </>
  );
}
