"use client";
import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { Field } from "@/components/ui/Field";
import { FormError } from "@/components/ui/FormError";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { loginAction, type FormState } from "@/server/actions/auth";
import { useErrorText } from "./useErrorText";

export function LoginForm() {
  const t = useTranslations("auth");
  const errorText = useErrorText();
  const [state, action] = useActionState<FormState, FormData>(loginAction, {});
  return (
    <form action={action} className="flex flex-col gap-4">
      <FormError message={errorText(state.error)} />
      <Field
        label={t("usernameOrEmail")} name="identifier" required autoComplete="username" autoCapitalize="none"
        spellCheck={false} defaultValue={state.values?.identifier}
      />
      <Field label={t("password")} name="password" type="password" required autoComplete="current-password" />
      <SubmitButton>{t("loginCta")}</SubmitButton>
    </form>
  );
}
