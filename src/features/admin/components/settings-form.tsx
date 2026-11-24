"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import { FormAlert } from "@/components/forms/form-alert";
import { applyFieldErrors } from "@/components/forms/server-errors";
import { SubmitButton } from "@/components/forms/submit-button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { settingsSchema, type SettingsInput } from "@/lib/validation/admin";
import { updateSettingsAction } from "../actions";

export function SettingsForm({
  initial,
  timeZones,
}: {
  initial: SettingsInput;
  timeZones: string[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [serverError, setServerError] = useState<string | null>(null);
  const form = useForm<SettingsInput>({
    resolver: zodResolver(settingsSchema),
    defaultValues: initial,
  });

  const onSubmit = form.handleSubmit((values) => {
    setServerError(null);
    startTransition(async () => {
      const result = await updateSettingsAction(values);
      if (!result.ok) {
        setServerError(result.error);
        applyFieldErrors(result, form.setError);
        return;
      }
      toast.success(result.message ?? "Saved.");
      form.reset(values);
      router.refresh();
    });
  });

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-6">
      {serverError ? <FormAlert variant="error">{serverError}</FormAlert> : null}
      <FieldGroup>
        <Field orientation="horizontal">
          <Controller
            control={form.control}
            name="selfRegistration"
            render={({ field }) => (
              <Checkbox
                id="selfRegistration"
                checked={field.value}
                onCheckedChange={(v) => field.onChange(v === true)}
              />
            )}
          />
          <div className="flex flex-col gap-1">
            <FieldLabel htmlFor="selfRegistration">
              Students can create their own accounts
            </FieldLabel>
            <FieldDescription>
              When off, the sign-up page is closed and only administrators create accounts.
            </FieldDescription>
          </div>
        </Field>
        <Field orientation="horizontal">
          <Controller
            control={form.control}
            name="emailEnabled"
            render={({ field }) => (
              <Checkbox
                id="emailEnabled"
                checked={field.value}
                onCheckedChange={(v) => field.onChange(v === true)}
              />
            )}
          />
          <div className="flex flex-col gap-1">
            <FieldLabel htmlFor="emailEnabled">Send notification emails</FieldLabel>
            <FieldDescription>
              Exam assigned, exam starting soon and results available. Notifications always appear
              in the app; account emails (verification, password reset, invitations) are always
              sent.
            </FieldDescription>
          </div>
        </Field>
        <Field>
          <FieldLabel htmlFor="timezone">System time zone</FieldLabel>
          <NativeSelect id="timezone" className="w-full sm:w-96" {...form.register("timezone")}>
            {timeZones.map((tz) => (
              <NativeSelectOption key={tz} value={tz}>
                {tz}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          <FieldDescription>
            Used for times in emails, PDFs and exported files. Pages always show times in each
            viewer&apos;s own time zone.
          </FieldDescription>
          <FieldError>{form.formState.errors.timezone?.message}</FieldError>
        </Field>
      </FieldGroup>
      <div>
        <SubmitButton pending={pending} pendingLabel="Saving…" disabled={!form.formState.isDirty}>
          Save settings
        </SubmitButton>
      </div>
    </form>
  );
}
