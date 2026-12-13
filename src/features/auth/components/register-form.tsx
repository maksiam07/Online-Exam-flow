"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { MailCheckIcon } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { useForm, useWatch } from "react-hook-form";
import { FormAlert } from "@/components/forms/form-alert";
import { applyFieldErrors } from "@/components/forms/server-errors";
import { SubmitButton } from "@/components/forms/submit-button";
import { PasswordField, TextField } from "@/components/forms/text-field";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { registerSchema, SIGNUP_ROLES, type SignupRole } from "@/lib/validation/auth";
import { registerAction } from "../actions";

export type SignupBatch = { id: string; name: string; code: string };

const ROLE_TEXT: Record<SignupRole, { label: string; hint: string }> = {
  STUDENT: { label: "I am a student", hint: "Take the exams your teachers invite you to." },
  TEACHER: {
    label: "I am a teacher",
    hint: "An administrator gives you your classes; then you create exams.",
  },
};

export function RegisterForm({
  consoleEmail,
  batches,
}: {
  consoleEmail: boolean;
  batches: SignupBatch[];
}) {
  const [pending, startTransition] = useTransition();
  const [serverError, setServerError] = useState<string | null>(null);
  const [doneMessage, setDoneMessage] = useState<string | null>(null);
  const form = useForm({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      name: "",
      email: "",
      password: "",
      confirmPassword: "",
      role: "STUDENT" as SignupRole,
      groupId: "",
    },
  });
  const { errors } = form.formState;
  const role = useWatch({ control: form.control, name: "role" });
  const askBatch = role === "STUDENT" && batches.length > 0;

  const onSubmit = form.handleSubmit((values) => {
    setServerError(null);
    if (values.role === "STUDENT" && batches.length > 0 && !values.groupId) {
      form.setError("groupId", { type: "required", message: "Choose your batch" });
      document.getElementById("groupId")?.focus();
      return;
    }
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
        <FieldSet>
          <FieldLegend variant="label">Who are you?</FieldLegend>
          <div className="grid gap-2 sm:grid-cols-2">
            {SIGNUP_ROLES.map((r) => (
              <label
                key={r}
                className="flex cursor-pointer gap-3 rounded-lg border p-3 has-checked:border-primary has-checked:bg-primary/5 has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
              >
                <input
                  type="radio"
                  value={r}
                  className="mt-0.5 size-4 accent-primary"
                  {...form.register("role")}
                />
                <span>
                  <span className="block text-sm font-medium">{ROLE_TEXT[r].label}</span>
                  <span className="block text-xs text-muted-foreground">{ROLE_TEXT[r].hint}</span>
                </span>
              </label>
            ))}
          </div>
        </FieldSet>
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
        {askBatch ? (
          <Field data-invalid={errors.groupId ? true : undefined}>
            <FieldLabel htmlFor="groupId">Your batch</FieldLabel>
            <NativeSelect
              id="groupId"
              className="w-full"
              aria-invalid={errors.groupId ? true : undefined}
              aria-describedby="groupId-description"
              {...form.register("groupId")}
            >
              <NativeSelectOption value="">Choose your batch…</NativeSelectOption>
              {batches.map((b) => (
                <NativeSelectOption key={b.id} value={b.id}>
                  {b.name} ({b.code})
                </NativeSelectOption>
              ))}
            </NativeSelect>
            <FieldDescription id="groupId-description">
              Teachers invite whole batches to exams. Wrong batch? Your administrator can move you.
            </FieldDescription>
            {errors.groupId?.message ? <FieldError>{errors.groupId.message}</FieldError> : null}
          </Field>
        ) : null}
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
        {role === "TEACHER" ? "Create teacher account" : "Create student account"}
      </SubmitButton>
    </form>
  );
}
