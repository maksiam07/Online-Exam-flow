"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { useFieldId } from "@/hooks/use-field-id";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { FormAlert } from "@/components/forms/form-alert";
import { applyFieldErrors } from "@/components/forms/server-errors";
import { SubmitButton } from "@/components/forms/submit-button";
import { TextField } from "@/components/forms/text-field";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { groupInputSchema, type GroupInput } from "@/lib/validation/group";
import { createGroupAction, deleteGroupAction, updateGroupAction } from "../actions";

export function GroupForm({
  basePath = "/teacher/groups",
  groupId,
  initial,
  subjects,
}: {
  groupId?: string;
  initial?: GroupInput;
  /** Where the class pages live: /teacher/groups or /admin/groups. */
  basePath?: string;
  subjects: { id: string; code: string; name: string }[];
}) {
  const router = useRouter();
  const fid = useFieldId();
  const [pending, startTransition] = useTransition();
  const [serverError, setServerError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const form = useForm({
    resolver: zodResolver(groupInputSchema),
    defaultValues: initial ?? {
      name: "",
      code: "",
      description: "",
      subjectId: subjects[0]?.id ?? "",
    },
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit((values) => {
    setServerError(null);
    startTransition(async () => {
      const result = groupId
        ? await updateGroupAction(groupId, values)
        : await createGroupAction(values);
      if (!result.ok) {
        setServerError(result.error);
        applyFieldErrors(result, form.setError);
        return;
      }
      toast.success(result.message ?? "Saved.");
      if (!groupId && result.data && typeof result.data === "object" && "id" in result.data) {
        router.push(`${basePath}/${String(result.data.id)}`);
      } else {
        router.refresh();
      }
    });
  });

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-6">
      {serverError ? <FormAlert variant="error">{serverError}</FormAlert> : null}
      <FieldGroup>
        <div className="grid gap-4 sm:grid-cols-[1fr_12rem]">
          <TextField
            id="name"
            label="Batch name"
            placeholder="e.g. CSE 3rd Year — Section B"
            registration={form.register("name")}
            error={errors.name?.message}
          />
          <TextField
            id="code"
            label="Code"
            placeholder="CSE-3B"
            registration={form.register("code")}
            error={errors.code?.message}
          />
        </div>
        <Field>
          <FieldLabel htmlFor={fid("subjectId")}>Class (optional)</FieldLabel>
          <NativeSelect id={fid("subjectId")} className="w-full" {...form.register("subjectId")}>
            <NativeSelectOption value="">No specific class</NativeSelectOption>
            {subjects.map((s) => (
              <NativeSelectOption key={s.id} value={s.id}>
                {s.code} — {s.name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          <FieldDescription>
            Teachers of this class can also invite the batch to exams.
          </FieldDescription>
        </Field>
        <TextField
          id="description"
          label="Description (optional)"
          registration={form.register("description")}
          error={errors.description?.message}
        />
      </FieldGroup>
      <div className="flex flex-wrap gap-2">
        <SubmitButton pending={pending} pendingLabel="Saving…">
          {groupId ? "Save batch" : "Create batch"}
        </SubmitButton>
        {groupId ? (
          <Button
            type="button"
            variant="ghost"
            className="ml-auto text-destructive"
            onClick={() => setConfirmDelete(true)}
          >
            Delete class
          </Button>
        ) : null}
      </div>
      {groupId ? (
        <ConfirmDialog
          open={confirmDelete}
          onOpenChange={setConfirmDelete}
          title="Delete this batch?"
          description="Students keep their accounts; only the batch and its member list are removed. Batches invited to exams cannot be deleted."
          confirmLabel="Delete batch"
          destructive
          onConfirm={async () => {
            const result = await deleteGroupAction(groupId);
            if (!result.ok) {
              toast.error(result.error);
              return;
            }
            toast.success(result.message ?? "Deleted.");
            router.push(basePath);
            router.refresh();
          }}
        />
      ) : null}
    </form>
  );
}
