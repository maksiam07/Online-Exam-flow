"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { MailCheckIcon } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { FormAlert } from "@/components/forms/form-alert";
import { applyFieldErrors } from "@/components/forms/server-errors";
import { SubmitButton } from "@/components/forms/submit-button";
import { PasswordField, TextField } from "@/components/forms/text-field";
import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import { registerSchema } from "@/lib/validation/auth";
import { registerAction } from "../actions";

export function RegisterForm({ consoleEmail }: { consoleEmail: boolean }) {
  const [pending, startTransition] = useTransition();
  const [serverError, setServerError] = useState<string | null>(null);
  const [doneMessage, setDoneMessage] = useState<string | null>(null);
  const form = useForm({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: "", email: "", password: "", confirmPassword: "" },
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit((values) => {
    setServerError(null);
    startTransition(async () => {
      const result = await registerAction(values);
      if (result.ok) {
        setDoneMessage(result.message ?? "Check your email to finish signing up.");
      } else {
        setServerError(result.error);
        applyFieldErrors(result, form.setError);
      }
    });
  });

  if (doneMessage) {
    return (
      <div
        className="flex flex-col items-center gap-4 text-center"
        role="status"
        aria-live="polite"
      >
        <MailCheckIcon className="size-10 text-primary" aria-hidden />
        <p className="text-sm">{doneMessage}</p>
        {consoleEmail ? (
          <p className="rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground">
            Development mode: emails are printed in the terminal running the dev server.
          </p>
        ) : null}
        <Button asChild variant="outline" className="w-full">
          <Link href="/login">Back to sign in</Link>
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-6">
      {serverError ? <FormAlert variant="error">{serverError}</FormAlert> : null}
      <FieldGroup>
        <TextField
          id="name"
          label="Full name"
          autoComplete="name"
          registration={form.register("name")}
          error={errors.name?.message}
        />
        <TextField
          id="email"
          label="Email"
          type="email"
          autoComplete="email"
          inputMode="email"
          registration={form.register("email")}
          error={errors.email?.message}
        />
        <PasswordField
          id="password"
          label="Password"
          autoComplete="new-password"
          description="At least 8 characters. A short sentence is easy to remember and hard to guess."
          registration={form.register("password")}
          error={errors.password?.message}
        />
        <PasswordField
          id="confirmPassword"
          label="Confirm password"
          autoComplete="new-password"
          registration={form.register("confirmPassword")}
          error={errors.confirmPassword?.message}
        />
      </FieldGroup>
      <SubmitButton pending={pending} pendingLabel="Creating account…" className="w-full">
        Create student account
      </SubmitButton>
    </form>
  );
}
