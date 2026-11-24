"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { FormAlert } from "@/components/forms/form-alert";
import { applyFieldErrors } from "@/components/forms/server-errors";
import { SubmitButton } from "@/components/forms/submit-button";
import { PasswordField } from "@/components/forms/text-field";
import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import { resetPasswordSchema } from "@/lib/validation/auth";
import { resetPasswordAction } from "../actions";

export function ResetPasswordForm({ token }: { token: string }) {
  const [pending, startTransition] = useTransition();
  const [serverError, setServerError] = useState<string | null>(null);
  const [doneMessage, setDoneMessage] = useState<string | null>(null);
  const form = useForm({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { token, password: "", confirmPassword: "" },
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit((values) => {
    setServerError(null);
    startTransition(async () => {
      const result = await resetPasswordAction(values);
      if (result.ok) setDoneMessage(result.message ?? "Password changed.");
      else {
        setServerError(result.error);
        applyFieldErrors(result, form.setError);
      }
    });
  });

  if (doneMessage) {
    return (
      <div className="flex flex-col gap-4">
        <FormAlert variant="success">{doneMessage}</FormAlert>
        <Button asChild className="w-full">
          <Link href="/login">Go to sign in</Link>
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-6">
      {serverError ? (
        <FormAlert variant="error">
          {serverError}{" "}
          <Link href="/forgot-password" className="font-medium underline underline-offset-4">
            Request a new link
          </Link>
        </FormAlert>
      ) : null}
      {errors.token?.message ? <FormAlert variant="error">{errors.token.message}</FormAlert> : null}
      <FieldGroup>
        <PasswordField
          id="password"
          label="New password"
          autoComplete="new-password"
          description="At least 8 characters."
          registration={form.register("password")}
          error={errors.password?.message}
        />
        <PasswordField
          id="confirmPassword"
          label="Confirm new password"
          autoComplete="new-password"
          registration={form.register("confirmPassword")}
          error={errors.confirmPassword?.message}
        />
      </FieldGroup>
      <SubmitButton pending={pending} pendingLabel="Saving…" className="w-full">
        Set new password
      </SubmitButton>
    </form>
  );
}
