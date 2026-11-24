"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { FormAlert } from "@/components/forms/form-alert";
import { applyFieldErrors } from "@/components/forms/server-errors";
import { SubmitButton } from "@/components/forms/submit-button";
import { PasswordField, TextField } from "@/components/forms/text-field";
import { FieldGroup } from "@/components/ui/field";
import { loginSchema } from "@/lib/validation/auth";
import { loginAction } from "../actions";
import { ResendVerification } from "./resend-verification";

export function LoginForm({ callbackUrl, notice }: { callbackUrl?: string; notice?: string }) {
  const [pending, startTransition] = useTransition();
  const [serverError, setServerError] = useState<{ message: string; code?: string } | null>(null);
  const form = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "", callbackUrl },
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit((values) => {
    setServerError(null);
    startTransition(async () => {
      const result = await loginAction(values);
      // On success the action redirects, so only failures come back here.
      if (result && !result.ok) {
        setServerError({ message: result.error, code: result.code });
        applyFieldErrors(result, form.setError);
        form.resetField("password");
      }
    });
  });

  return (
    <div className="flex flex-col gap-6">
      {notice && !serverError ? <FormAlert variant="success">{notice}</FormAlert> : null}
      {serverError ? <FormAlert variant="error">{serverError.message}</FormAlert> : null}
      {/* Rendered beside (never inside) the login form: nested <form>s are invalid HTML. */}
      {serverError?.code === "email_not_verified" ? (
        <ResendVerification defaultEmail={form.getValues("email")} />
      ) : null}

      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-6">
        <FieldGroup>
          <TextField
            id="email"
            label="Email"
            type="email"
            autoComplete="email"
            inputMode="email"
            registration={form.register("email")}
            error={errors.email?.message}
          />
          <div className="flex flex-col gap-2">
            <PasswordField
              id="password"
              label="Password"
              autoComplete="current-password"
              registration={form.register("password")}
              error={errors.password?.message}
            />
            <Link
              href="/forgot-password"
              className="self-end text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
            >
              Forgot your password?
            </Link>
          </div>
        </FieldGroup>

        <SubmitButton pending={pending} pendingLabel="Signing in…" className="w-full">
          Sign in
        </SubmitButton>
      </form>
    </div>
  );
}
