"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { FormAlert } from "@/components/forms/form-alert";
import { applyFieldErrors } from "@/components/forms/server-errors";
import { SubmitButton } from "@/components/forms/submit-button";
import { TextField } from "@/components/forms/text-field";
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
import { Textarea } from "@/components/ui/textarea";
import { bankInputSchema, type BankInputRaw } from "@/lib/validation/question";
import { createBankAction, deleteBankAction, updateBankAction } from "../actions";

type SubjectOption = { id: string; code: string; name: string };

export function BankForm({
  subjects,
  bankId,
  initial,
  subjectLocked = false,
}: {
  subjects: SubjectOption[];
  bankId?: string;
  initial?: BankInputRaw;
  subjectLocked?: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [serverError, setServerError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const form = useForm({
    resolver: zodResolver(bankInputSchema),
    defaultValues: initial ?? {
      name: "",
      description: "",
      subjectId: subjects[0]?.id ?? "",
      visibility: "PRIVATE" as const,
    },
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit((values) => {
    setServerError(null);
    startTransition(async () => {
      const result = bankId
        ? await updateBankAction(bankId, values)
        : await createBankAction(values);
      if (!result.ok) {
        setServerError(result.error);
        applyFieldErrors(result, form.setError);
        return;
      }
      toast.success(result.message ?? "Saved.");
      router.push("/teacher/banks");
      router.refresh();
    });
  });

  const deleteBank = async () => {
    if (!bankId) return;
    const result = await deleteBankAction(bankId);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success(result.message ?? "Deleted.");
    router.push("/teacher/banks");
    router.refresh();
  };

  return (
    <form onSubmit={onSubmit} noValidate className="flex max-w-2xl flex-col gap-6">
      {serverError ? <FormAlert variant="error">{serverError}</FormAlert> : null}
      <FieldGroup>
        <TextField
          id="name"
          label="Name"
          placeholder="e.g. SQL fundamentals"
          registration={form.register("name")}
          error={errors.name?.message}
        />
        <Field data-invalid={errors.subjectId ? true : undefined}>
          <FieldLabel htmlFor="subjectId">Subject</FieldLabel>
          {subjectLocked ? (
            // Disabled controls are excluded from form values, so the value travels in a hidden input.
            <>
              <input type="hidden" {...form.register("subjectId")} />
              <NativeSelect
                id="subjectId"
                className="w-full"
                disabled
                defaultValue={initial?.subjectId}
              >
                {subjects.map((s) => (
                  <NativeSelectOption key={s.id} value={s.id}>
                    {s.code} — {s.name}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </>
          ) : (
            <NativeSelect
              id="subjectId"
              className="w-full"
              aria-invalid={errors.subjectId ? true : undefined}
              {...form.register("subjectId")}
            >
              {subjects.map((s) => (
                <NativeSelectOption key={s.id} value={s.id}>
                  {s.code} — {s.name}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          )}
          {subjectLocked ? (
            <FieldDescription>
              The subject is fixed once the bank contains questions.
            </FieldDescription>
          ) : null}
          {errors.subjectId?.message ? <FieldError>{errors.subjectId.message}</FieldError> : null}
        </Field>
        <Field>
          <FieldLabel htmlFor="description">Description (optional)</FieldLabel>
          <Textarea id="description" rows={3} {...form.register("description")} />
          {errors.description?.message ? (
            <FieldError>{errors.description.message}</FieldError>
          ) : null}
        </Field>
        <FieldSet>
          <FieldLegend variant="label">Who can use it?</FieldLegend>
          <div className="grid gap-3 sm:grid-cols-2">
            {(
              [
                ["PRIVATE", "Private", "Only you can see and use these questions."],
                [
                  "SHARED",
                  "Shared",
                  "Other teachers of this subject can view and use them (read-only).",
                ],
              ] as const
            ).map(([value, label, hint]) => (
              <label
                key={value}
                className="flex cursor-pointer gap-3 rounded-lg border p-3 has-checked:border-primary has-checked:bg-primary/5 has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
              >
                <input
                  type="radio"
                  value={value}
                  className="mt-0.5 size-4 accent-primary"
                  {...form.register("visibility")}
                />
                <span>
                  <span className="block text-sm font-medium">{label}</span>
                  <span className="block text-xs text-muted-foreground">{hint}</span>
                </span>
              </label>
            ))}
          </div>
        </FieldSet>
      </FieldGroup>

      <div className="flex flex-wrap gap-2">
        <SubmitButton pending={pending} pendingLabel="Saving…">
          {bankId ? "Save changes" : "Create bank"}
        </SubmitButton>
        <Button type="button" variant="ghost" onClick={() => router.back()}>
          Cancel
        </Button>
        {bankId ? (
          <Button
            type="button"
            variant="destructive"
            className="ml-auto"
            onClick={() => setConfirmDelete(true)}
          >
            Delete bank
          </Button>
        ) : null}
      </div>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Delete this question bank?"
        description="Only empty banks can be deleted. This cannot be undone."
        confirmLabel="Delete bank"
        destructive
        onConfirm={deleteBank}
      />
    </form>
  );
}
