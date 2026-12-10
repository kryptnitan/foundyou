"use client";
import { useFormatter, useTranslations } from "next-intl";
import { useActionState, useState } from "react";
import { Avatar } from "@/components/Avatar";
import { ChipPicker } from "@/components/ui/ChipPicker";
import { FormError } from "@/components/ui/FormError";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { card, hint, input, label } from "@/components/ui/styles";
import { cn } from "@/lib/cn";
import { flag } from "@/lib/flag";
import {
  AVATAR_COLORS, AVATAR_EMOJIS, INTERESTS, LANGUAGE_CODES, LANGUAGE_NAMES, MAX_INTERESTS, MAX_LANGUAGES,
  type AvatarColor,
} from "@/lib/constants";
import { saveProfileAction } from "@/server/actions/profile";
import type { FormState } from "@/server/actions/auth";
import type { Profile } from "@/server/backend/types";
import { useErrorText } from "./useErrorText";

const swatch: Record<AvatarColor, string> = {
  sunshine: "bg-sunshine", rose: "bg-rose", sky: "bg-sky", mint: "bg-mint", coral: "bg-coral", tangerine: "bg-tangerine",
};

export function ProfileForm({
  profile, variant, usernameAvailableAt, countries,
}: {
  profile: Profile; variant: "onboarding" | "edit"; usernameAvailableAt: string | null;
  /** Localized + sorted on the server so server and browser render identical text. */
  countries: { code: string; name: string }[];
}) {
  const t = useTranslations("profile");
  const tc = useTranslations("common");
  const ti = useTranslations("interests");
  const to = useTranslations("onboarding");
  const format = useFormatter();
  const errorText = useErrorText();
  const [state, action] = useActionState<FormState, FormData>(saveProfileAction, {});
  const [emoji, setEmoji] = useState(profile.avatar_emoji);
  const [color, setColor] = useState<AvatarColor>(profile.avatar_color);

  const langName = (code: string) => LANGUAGE_NAMES[code as keyof typeof LANGUAGE_NAMES] ?? code;

  const cooldownMsg = usernameAvailableAt
    ? t("usernameCooldown", { date: format.dateTime(new Date(usernameAvailableAt), { dateStyle: "medium", timeZone: "UTC" }) })
    : t("usernameChangeHint");
  const error = state.error === "usernameCooldown" ? cooldownMsg : errorText(state.error);

  return (
    <form action={action} className="flex flex-col gap-5">
      <FormError message={error} />
      {state.ok && (
        <p role="status" className="animate-pop-in rounded-2xl bg-mint/15 px-4 py-3 text-sm font-bold text-mint-ink">
          ✓ {t("saved")}
        </p>
      )}

      {/* Avatar */}
      <fieldset className={cn(card, "p-4")}>
        <legend className="sr-only">{t("avatar")}</legend>
        <div className="flex items-center gap-4">
          <Avatar emoji={emoji} color={color} size="lg" />
          <div className="grid grid-cols-3 gap-2 min-[360px]:flex min-[360px]:gap-1.5" role="radiogroup" aria-label={t("color")}>
            {AVATAR_COLORS.map((c) => (
              <label key={c} className="cursor-pointer">
                <input type="radio" name="avatar_color" value={c} checked={color === c} onChange={() => setColor(c)} className="peer sr-only" />
                <span className={cn("block h-7 w-7 rounded-full ring-offset-2 ring-offset-surface transition peer-checked:ring-3 peer-checked:ring-espresso peer-focus-visible:ring-3 peer-focus-visible:ring-coral", swatch[c])} />
                <span className="sr-only">{c}</span>
              </label>
            ))}
          </div>
        </div>
        <div className="mt-4 grid grid-cols-8 gap-1.5" role="radiogroup" aria-label={t("emoji")}>
          {AVATAR_EMOJIS.map((e) => (
            <label key={e} className="cursor-pointer">
              <input type="radio" name="avatar_emoji" value={e} checked={emoji === e} onChange={() => setEmoji(e)} className="peer sr-only" />
              <span className="flex aspect-square items-center justify-center rounded-xl text-2xl transition hover:bg-sand/60 peer-checked:bg-coral/15 peer-checked:ring-2 peer-checked:ring-coral peer-focus-visible:ring-2 peer-focus-visible:ring-coral">
                {e}
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      {variant === "edit" && (
        <div>
          <label htmlFor="username" className={label}>{t("username")}</label>
          <div className="relative">
            <span className="pointer-events-none absolute inset-y-0 start-4 flex items-center font-bold text-cocoa">@</span>
            <input
              id="username" name="username" defaultValue={profile.username} disabled={!!usernameAvailableAt}
              autoCapitalize="none" spellCheck={false} maxLength={20} dir="ltr"
              className={cn(input, "ps-9 disabled:bg-sand/40 disabled:text-cocoa")}
            />
          </div>
          <p className={hint}>{cooldownMsg}</p>
        </div>
      )}

      <div>
        <label htmlFor="bio" className={label}>{t("bio")} <span className="font-normal text-cocoa">({tc("optional")})</span></label>
        <textarea id="bio" name="bio" rows={2} maxLength={160} defaultValue={profile.bio} placeholder={t("bioPlaceholder")} className={cn(input, "resize-none")} />
      </div>

      <div>
        <p className={label}>{t("interests")}</p>
        <p className="-mt-1 mb-2 text-sm text-cocoa">{t("interestsHint", { max: MAX_INTERESTS })}</p>
        <ChipPicker name="interests" options={INTERESTS} initial={profile.interests} max={MAX_INTERESTS} labelFor={(o) => ti(o)} />
      </div>

      <div>
        <p className={label}>{t("languages")}</p>
        <p className="-mt-1 mb-2 text-sm text-cocoa">{t("languagesHint", { max: MAX_LANGUAGES })}</p>
        <ChipPicker name="languages" options={LANGUAGE_CODES} initial={profile.languages} max={MAX_LANGUAGES} labelFor={langName} accent="sky" />
      </div>

      <div>
        <label htmlFor="country" className={label}>{t("country")} <span className="font-normal text-cocoa">({tc("optional")})</span></label>
        <select id="country" name="country" defaultValue={profile.country ?? ""} className={input}>
          <option value="">{t("noCountry")}</option>
          {countries.map((c) => (
            <option key={c.code} value={c.code}>{flag(c.code)} {c.name}</option>
          ))}
        </select>
      </div>

      <label className={cn(card, "flex cursor-pointer items-start justify-between gap-4 p-4")}>
        <span>
          <span className="block font-display font-bold">{t("hideOnline")}</span>
          <span className="block text-sm text-cocoa">{t("hideOnlineHint")}</span>
        </span>
        <input type="checkbox" name="hide_online" defaultChecked={profile.hide_online} className="mt-1 h-6 w-6 shrink-0 accent-coral" />
      </label>

      {variant === "onboarding" ? (
        <SubmitButton name="next" value="match" pendingText={tc("saving")}>{to("done")}</SubmitButton>
      ) : (
        <SubmitButton pendingText={tc("saving")}>{tc("save")}</SubmitButton>
      )}
    </form>
  );
}

