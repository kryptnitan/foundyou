"use client";
import { useTranslations } from "next-intl";
import { useActionState, useState } from "react";
import { ChipPicker } from "@/components/ui/ChipPicker";
import { FormError } from "@/components/ui/FormError";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { card, input, label } from "@/components/ui/styles";
import { cn } from "@/lib/cn";
import { GENDERS } from "@/lib/constants";
import { saveDatingPrefsAction } from "@/server/actions/profile";
import type { FormState } from "@/server/actions/auth";
import type { PrivateProfile } from "@/server/backend/types";
import { useErrorText } from "./useErrorText";

export function DatingPrefsForm({ prefs }: { prefs: PrivateProfile }) {
  const t = useTranslations("profile");
  const tc = useTranslations("common");
  const errorText = useErrorText();
  const [state, action] = useActionState<FormState, FormData>(saveDatingPrefsAction, {});
  const [min, setMin] = useState(prefs.age_min);
  const [max, setMax] = useState(prefs.age_max);

  return (
    <form action={action} className={cn(card, "flex flex-col gap-5 border-2 border-rose-tint p-5")}>
      <div>
        <h2 className="font-display text-xl font-black text-rose-ink">💗 {t("datingTitle")}</h2>
        <p className="mt-1 text-sm text-cocoa">{t("datingHint")}</p>
      </div>
      <FormError message={errorText(state.error)} />
      {state.ok && <p role="status" className="rounded-2xl bg-mint/15 px-4 py-2 text-sm font-bold text-mint-ink">✓ {t("saved")}</p>}

      <div>
        <label htmlFor="gender" className={label}>{t("gender")}</label>
        <select id="gender" name="gender" defaultValue={prefs.gender} className={input}>
          {GENDERS.map((g) => <option key={g} value={g}>{t(`genders.${g}`)}</option>)}
        </select>
      </div>

      <div>
        <p className={label}>{t("seeking")}</p>
        <ChipPicker
          name="seeking" options={GENDERS.filter((g) => g !== "unspecified")} initial={prefs.seeking}
          max={4} labelFor={(g) => t(`genders.${g}`)} accent="rose"
        />
      </div>

      <div>
        <p className={label}>
          {t("ageRange")}: <span className="text-rose-ink">{t("ageRangeValue", { min, max })}</span>
        </p>
        <div className="flex items-center gap-3" dir="ltr">
          <input
            type="number" name="age_min" min={18} max={99} value={min} aria-label="min"
            onChange={(e) => setMin(Math.min(Number(e.target.value) || 18, max))} className={cn(input, "text-center")}
          />
          <span className="font-bold text-cocoa">–</span>
          <input
            type="number" name="age_max" min={18} max={99} value={max} aria-label="max"
            onChange={(e) => setMax(Math.max(Number(e.target.value) || 99, min))} className={cn(input, "text-center")}
          />
        </div>
      </div>

      <SubmitButton pendingText={tc("saving")} className="bg-rose hover:bg-rose-ink">{tc("save")}</SubmitButton>
    </form>
  );
}
