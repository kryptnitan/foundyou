"use client";
import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { Field } from "@/components/ui/Field";
import { FormError } from "@/components/ui/FormError";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { onboardingAccountAction, type FormState } from "@/server/actions/auth";
import { AgeConsentFields } from "./AgeConsentFields";
import { useErrorText } from "./useErrorText";

export function OnboardingAccountForm() {
  const t = useTranslations("auth");
  const tc = useTranslations("common");
  const errorText = useErrorText();
  const [state, action] = useActionState<FormState, FormData>(onboardingAccountAction, {});
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <FormError message={errorText(state.error)} />
      <Field
        label={t("username")} name="username" required autoCapitalize="none" spellCheck={false}
        maxLength={20} defaultValue={state.values?.username} hint={t("usernameHint")}
      />
      <AgeConsentFields dob={state.values?.dob} />
      <SubmitButton pendingText={tc("saving")}>{tc("continue")}</SubmitButton>
    </form>
  );
}
