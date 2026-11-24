"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { FormAlert } from "@/components/forms/form-alert";
import { applyFieldErrors } from "@/components/forms/server-errors";
import { SubmitButton } from "@/components/forms/submit-button";
import { TextField } from "@/components/forms/text-field";
import { emailOnlySchema } from "@/lib/validation/auth";
import { requestPasswordResetAction } from "../actions";

export function ForgotPasswordForm() {
  const [pending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string } | null>(null);
  const form = useForm({ resolver: zodResolver(emailOnlySchema), defaultValues: { email: "" } });

  const onSubmit = form.handleSubmit((values) => {
    setFeedback(null);
    startTransition(async () => {
      const result = await requestPasswordResetAction(values);
      if (result.ok) {
        setFeedback({ ok: true, message: result.message ?? "" });
        form.reset();
      } else {
        setFeedback({ ok: false, message: result.error });
        applyFieldErrors(result, form.setError);
      }
    });
  });

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-6">
      {feedback ? (
        <FormAlert variant={feedback.ok ? "success" : "error"}>{feedback.message}</FormAlert>
      ) : null}
      <TextField
        id="email"
        label="Email"
        type="email"
        autoComplete="email"
        inputMode="email"
        registration={form.register("email")}
        error={form.formState.errors.email?.message}
      />
      <SubmitButton pending={pending} pendingLabel="Sending…" className="w-full">
        Send reset link
      </SubmitButton>
    </form>
  );
}
