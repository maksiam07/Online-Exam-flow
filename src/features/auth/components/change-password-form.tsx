"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { FormAlert } from "@/components/forms/form-alert";
import { applyFieldErrors } from "@/components/forms/server-errors";
import { SubmitButton } from "@/components/forms/submit-button";
import { PasswordField } from "@/components/forms/text-field";
import { FieldGroup } from "@/components/ui/field";
import { changePasswordSchema } from "@/lib/validation/auth";
import { changePasswordAction } from "../actions";

export function ChangePasswordForm() {
  const [pending, startTransition] = useTransition();
  const [serverError, setServerError] = useState<string | null>(null);
  const form = useForm({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { currentPassword: "", newPassword: "", confirmPassword: "" },
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit((values) => {
    setServerError(null);
    startTransition(async () => {
      // Success signs the user out everywhere and redirects to the login page.
      const result = await changePasswordAction(values);
      if (result && !result.ok) {
        setServerError(result.error);
        applyFieldErrors(result, form.setError);
      }
    });
  });

  return (
    <form onSubmit={onSubmit} noValidate className="flex max-w-md flex-col gap-6">
      {serverError ? <FormAlert variant="error">{serverError}</FormAlert> : null}
      <FieldGroup>
        <PasswordField
          id="currentPassword"
          label="Current password"
          autoComplete="current-password"
          registration={form.register("currentPassword")}
          error={errors.currentPassword?.message}
        />
        <PasswordField
          id="newPassword"
          label="New password"
          autoComplete="new-password"
          description="At least 8 characters. You will be signed out on all devices."
          registration={form.register("newPassword")}
          error={errors.newPassword?.message}
        />
        <PasswordField
          id="confirmPassword"
          label="Confirm new password"
          autoComplete="new-password"
          registration={form.register("confirmPassword")}
          error={errors.confirmPassword?.message}
        />
      </FieldGroup>
      <SubmitButton pending={pending} pendingLabel="Saving…" className="self-start">
        Change password
      </SubmitButton>
    </form>
  );
}
