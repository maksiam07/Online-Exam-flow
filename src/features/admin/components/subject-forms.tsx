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
import { FieldGroup } from "@/components/ui/field";
import { subjectSchema, type SubjectInput } from "@/lib/validation/admin";
import {
  createSubjectAction,
  setSubjectArchivedAction,
  setSubjectTeachersAction,
  updateSubjectAction,
} from "../actions";
import { ChecklistForm } from "./user-admin-panel";

export function SubjectForm({
  subjectId,
  initial,
}: {
  subjectId?: string;
  initial?: SubjectInput;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [serverError, setServerError] = useState<string | null>(null);
  const form = useForm<SubjectInput>({
    resolver: zodResolver(subjectSchema),
    defaultValues: initial ?? { code: "", name: "", description: "" },
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit((values) => {
    setServerError(null);
    startTransition(async () => {
      const result = subjectId
        ? await updateSubjectAction(subjectId, values)
        : await createSubjectAction(values);
      if (!result.ok) {
        setServerError(result.error);
        applyFieldErrors(result, form.setError);
        return;
      }
      toast.success(result.message ?? "Saved.");
      if (!subjectId && result.data && typeof result.data === "object" && "id" in result.data) {
        router.push(`/admin/subjects/${String(result.data.id)}`);
      } else {
        router.refresh();
      }
    });
  });

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-6">
      {serverError ? <FormAlert variant="error">{serverError}</FormAlert> : null}
      <FieldGroup>
        <div className="grid gap-4 sm:grid-cols-[10rem_1fr]">
          <TextField
            id="code"
            label="Code"
            placeholder="CSE301"
            registration={form.register("code")}
            error={errors.code?.message}
          />
          <TextField
            id="name"
            label="Name"
            placeholder="Operating Systems"
            registration={form.register("name")}
            error={errors.name?.message}
          />
        </div>
        <TextField
          id="description"
          label="Description (optional)"
          registration={form.register("description")}
          error={errors.description?.message}
        />
      </FieldGroup>
      <div>
        <SubmitButton pending={pending} pendingLabel="Saving…">
          {subjectId ? "Save subject" : "Create subject"}
        </SubmitButton>
      </div>
    </form>
  );
}

export function SubjectArchiveButton({
  subjectId,
  archived,
}: {
  subjectId: string;
  archived: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const toggle = () =>
    new Promise<void>((resolve) =>
      start(async () => {
        const result = await setSubjectArchivedAction(subjectId, !archived);
        if (result.ok) toast.success(result.message ?? "Saved.");
        else toast.error(result.error);
        router.refresh();
        resolve();
      }),
    );
  return (
    <>
      <Button variant="outline" disabled={pending} onClick={() => setOpen(true)}>
        {archived ? "Restore subject" : "Archive subject"}
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={archived ? "Restore this subject?" : "Archive this subject?"}
        description={
          archived
            ? "Teachers can create new banks, classes and exams for it again."
            : "It disappears from teachers' lists for new work. Existing banks, exams and results are kept."
        }
        confirmLabel={archived ? "Restore" : "Archive"}
        onConfirm={toggle}
      />
    </>
  );
}

export function SubjectTeachersForm({
  subjectId,
  teachers,
  initial,
}: {
  subjectId: string;
  teachers: { id: string; name: string; email: string; status: "ACTIVE" | "SUSPENDED" }[];
  initial: string[];
}) {
  return (
    <ChecklistForm
      idPrefix="teacher"
      options={teachers.map((t) => ({
        id: t.id,
        label: t.name,
        hint: `${t.email}${t.status === "SUSPENDED" ? " · suspended" : ""}`,
      }))}
      initial={initial}
      saveLabel="Save teachers"
      emptyText="There are no teacher accounts yet. Create one under Users."
      onSave={(ids) => setSubjectTeachersAction(subjectId, ids)}
    />
  );
}
