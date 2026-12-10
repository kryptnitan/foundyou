"use client";
import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { Field } from "@/components/ui/Field";
import { FormError } from "@/components/ui/FormError";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { signupAction, type FormState } from "@/server/actions/auth";
import { AgeConsentFields } from "./AgeConsentFields";
import { useErrorText } from "./useErrorText";

export function SignupForm() {
  const t = useTranslations("auth");
  const tc = useTranslations("common");
  const errorText = useErrorText();
  const [state, action] = useActionState<FormState, FormData>(signupAction, {});
  const v = state.values ?? {};
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <FormError message={errorText(state.error)} />
      <Field
        label={t("username")} name="username" required autoComplete="username" autoCapitalize="none"
        spellCheck={false} minLength={3} maxLength={20} pattern="[A-Za-z0-9_]{3,20}" defaultValue={v.username}
        hint={t("usernameHint")}
        error={state.error?.startsWith("username") ? state.error : undefined}
      />
      <Field label={t("password")} name="password" type="password" required minLength={8} autoComplete="new-password" hint={t("passwordHint")} />
      <Field
        label={`${t("email")} (${tc("optional")})`} name="email" type="email" autoComplete="email"
        defaultValue={v.email} hint={t("emailHint")}
      />
      <AgeConsentFields dob={v.dob} />
      <SubmitButton pendingText={tc("saving")}>{t("signupCta")}</SubmitButton>
    </form>
  );
}
