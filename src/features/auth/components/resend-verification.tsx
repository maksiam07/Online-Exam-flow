"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { FormAlert } from "@/components/forms/form-alert";
import { SubmitButton } from "@/components/forms/submit-button";
import { TextField } from "@/components/forms/text-field";
import { emailOnlySchema } from "@/lib/validation/auth";
import { resendVerificationAction } from "../actions";

export function ResendVerification({ defaultEmail = "" }: { defaultEmail?: string }) {
  const [pending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string } | null>(null);
  const form = useForm({
    resolver: zodResolver(emailOnlySchema),
    defaultValues: { email: defaultEmail },
  });

  const onSubmit = form.handleSubmit((values) => {
    startTransition(async () => {
      const result = await resendVerificationAction(values);
      setFeedback(
        result.ok
          ? { ok: true, message: result.message ?? "" }
          : { ok: false, message: result.error },
      );
    });
  });

  return (
    <form
      onSubmit={onSubmit}
      noValidate
      aria-label="Resend confirmation email"
      className="flex flex-col gap-3 rounded-lg border bg-muted/40 p-4"
    >
      <p className="text-sm font-medium">Need a new confirmation link?</p>
      <TextField
        id="resend-email"
        label="Email"
        type="email"
        autoComplete="email"
        registration={form.register("email")}
        error={form.formState.errors.email?.message}
      />
      {feedback ? (
        <FormAlert variant={feedback.ok ? "success" : "error"}>{feedback.message}</FormAlert>
      ) : null}
      <SubmitButton pending={pending} variant="outline" pendingLabel="Sending…">
        Send confirmation link
      </SubmitButton>
    </form>
  );
}
