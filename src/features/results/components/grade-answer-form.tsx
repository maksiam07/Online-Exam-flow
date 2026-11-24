"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { PencilIcon, RotateCcwIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { applyFieldErrors } from "@/components/forms/server-errors";
import { SubmitButton } from "@/components/forms/submit-button";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { marksToCents } from "@/lib/domain/marks";
import { GRADING_LIMITS, manualGradeSchema, type ManualGradeInput } from "@/lib/validation/grading";
import { gradeAnswerAction, revertAnswerGradeAction } from "../actions";

type Props = {
  answerId: string;
  /** The question's marks (upper bound). */
  maxMarks: string;
  awarded: string | null;
  feedback: string | null;
  gradingStatus: "UNGRADED" | "AUTO" | "PENDING_MANUAL" | "MANUAL";
  isEssay: boolean;
  /** Auto-graded answers start collapsed behind an "Adjust marks" button. */
  collapsible?: boolean;
};

export function GradeAnswerForm({
  answerId,
  maxMarks,
  awarded,
  feedback,
  gradingStatus,
  isEssay,
  collapsible = false,
}: Props) {
  const router = useRouter();
  const id = useId();
  const [open, setOpen] = useState(!collapsible);
  const [pending, startTransition] = useTransition();
  const form = useForm<ManualGradeInput>({
    resolver: zodResolver(manualGradeSchema),
    defaultValues: {
      // Negative automatic marks cannot be entered by hand; start from 0 instead.
      marks: awarded === null ? "" : awarded.startsWith("-") ? "0" : awarded,
      feedback: feedback ?? "",
    },
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit((values) => {
    if (marksToCents(values.marks) > marksToCents(maxMarks)) {
      form.setError("marks", { message: `At most ${maxMarks} marks.` }, { shouldFocus: true });
      return;
    }
    startTransition(async () => {
      const result = await gradeAnswerAction(answerId, values);
      if (!result.ok) {
        applyFieldErrors(result, form.setError);
        toast.error(result.error);
        return;
      }
      toast.success(result.message ?? "Saved.");
      if (collapsible) setOpen(false);
      router.refresh();
    });
  });

  const revert = () =>
    startTransition(async () => {
      const result = await revertAnswerGradeAction(answerId);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(result.message ?? "Done.");
      router.refresh();
    });

  const canRevert = gradingStatus === "MANUAL";

  if (!open) {
    return (
      <div className="flex flex-wrap gap-2 border-t pt-3">
        <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}>
          <PencilIcon aria-hidden /> Adjust marks
        </Button>
        {canRevert ? (
          <Button type="button" variant="ghost" size="sm" onClick={revert} disabled={pending}>
            <RotateCcwIcon aria-hidden /> {isEssay ? "Clear grade" : "Use automatic grade"}
          </Button>
        ) : null}
      </div>
    );
  }

  return (
    <form
      onSubmit={onSubmit}
      noValidate
      className="flex flex-col gap-3 border-t pt-3"
      aria-label="Grade this answer"
    >
      <div className="grid gap-3 sm:grid-cols-[10rem_minmax(0,1fr)]">
        <Field data-invalid={errors.marks ? true : undefined}>
          <FieldLabel htmlFor={`${id}-marks`}>Marks (0–{maxMarks})</FieldLabel>
          <Input
            id={`${id}-marks`}
            inputMode="decimal"
            autoComplete="off"
            aria-invalid={errors.marks ? true : undefined}
            {...form.register("marks")}
          />
          {errors.marks?.message ? <FieldError>{errors.marks.message}</FieldError> : null}
        </Field>
        <Field data-invalid={errors.feedback ? true : undefined}>
          <FieldLabel htmlFor={`${id}-feedback`}>Feedback for the student (optional)</FieldLabel>
          <Textarea
            id={`${id}-feedback`}
            rows={2}
            maxLength={GRADING_LIMITS.feedback}
            aria-invalid={errors.feedback ? true : undefined}
            {...form.register("feedback")}
          />
          {errors.feedback?.message ? (
            <FieldError>{errors.feedback.message}</FieldError>
          ) : (
            <FieldDescription>Shown on the student&apos;s result page.</FieldDescription>
          )}
        </Field>
      </div>
      <div className="flex flex-wrap gap-2">
        <SubmitButton size="sm" pending={pending} pendingLabel="Saving…">
          Save grade
        </SubmitButton>
        {collapsible ? (
          <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(false)}>
            Cancel
          </Button>
        ) : null}
        {canRevert ? (
          <Button type="button" variant="ghost" size="sm" onClick={revert} disabled={pending}>
            <RotateCcwIcon aria-hidden /> {isEssay ? "Clear grade" : "Use automatic grade"}
          </Button>
        ) : null}
      </div>
    </form>
  );
}
