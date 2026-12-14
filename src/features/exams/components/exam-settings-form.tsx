"use client";

import { LockIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import {
  get,
  set,
  useForm,
  useWatch,
  type FieldErrors,
  type Path,
  type Resolver,
} from "react-hook-form";
import { toast } from "sonner";
import { useFieldId } from "@/hooks/use-field-id";
import { FormAlert } from "@/components/forms/form-alert";
import { SubmitButton } from "@/components/forms/submit-button";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useIsClient } from "@/hooks/use-is-client";
import { localValueToIso, nextFullHour, toDateTimeLocalValue } from "@/lib/datetime-local";
import {
  EXAM_LIMITS,
  RESULTS_VISIBILITIES,
  RESULTS_VISIBILITY_LABEL,
  REVIEW_MODES,
  REVIEW_MODE_LABEL,
} from "@/lib/exams/constants";
import { LIMITED_EDITABLE_FIELDS, type SettingsLock } from "@/lib/exams/phase";
import { createExamSchema, examSettingsSchema } from "@/lib/validation/exam";
import { createExamAction, updateExamSettingsAction } from "../actions";

/** Settings as plain values; dates are ISO instants. */
export type SettingsValues = {
  title: string;
  instructions: string;
  durationMinutes: string;
  startsAt: string;
  endsAt: string;
  passMarks: string;
  negativeMarkPercent: string;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  requireFullscreen: boolean;
  maxAttempts: string;
  resultsVisibility: (typeof RESULTS_VISIBILITIES)[number];
  reviewMode: (typeof REVIEW_MODES)[number];
};

/** Form state: like SettingsValues but dates in the browser's datetime-local format. */
type FormValues = SettingsValues & { subjectId: string };

type Subject = { id: string; code: string; name: string };

export function defaultSettings(now: Date): SettingsValues {
  const start = nextFullHour(now, 23);
  return {
    title: "",
    instructions: "",
    durationMinutes: "60",
    startsAt: start.toISOString(),
    endsAt: new Date(start.getTime() + 2 * 60 * 60 * 1000).toISOString(),
    passMarks: "0",
    negativeMarkPercent: "0",
    shuffleQuestions: true,
    shuffleOptions: true,
    requireFullscreen: false,
    maxAttempts: "1",
    resultsVisibility: "AFTER_CLOSE",
    reviewMode: "RESPONSES",
  };
}

type Props = {
  mode: "create" | "edit";
  examId?: string;
  initial?: SettingsValues;
  subjects?: Subject[];
  lock?: SettingsLock;
  /** Shown next to the pass mark, e.g. the current total of a draft. */
  totalMarksHint?: string;
  /** Create mode: the class (subject) picked when it is one of `subjects`. */
  defaultSubjectId?: string;
};

/** Fields kept under "More settings" so the first screen stays short. */
const ADVANCED_FIELDS = [
  "negativeMarkPercent",
  "maxAttempts",
  "shuffleQuestions",
  "shuffleOptions",
  "requireFullscreen",
  "resultsVisibility",
  "reviewMode",
] as const;

/** The form needs the viewer's timezone, so it only renders in the browser. */
export function ExamSettingsForm(props: Props) {
  const isClient = useIsClient();
  if (!isClient) {
    return (
      <div className="flex flex-col gap-4" aria-busy="true" aria-label="Loading settings">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-9 w-full" />
        ))}
      </div>
    );
  }
  return <SettingsFormInner {...props} />;
}

function toInput(v: FormValues, mode: Props["mode"]) {
  const { subjectId, ...rest } = v;
  const base = {
    ...rest,
    startsAt: localValueToIso(v.startsAt),
    endsAt: localValueToIso(v.endsAt),
  };
  return mode === "create" ? { ...base, subjectId } : base;
}

function SettingsFormInner({
  mode,
  examId,
  initial,
  subjects = [],
  lock = "none",
  totalMarksHint,
  defaultSubjectId,
}: Props) {
  const router = useRouter();
  const fid = useFieldId();
  const [pending, startTransition] = useTransition();
  const [serverError, setServerError] = useState<string | null>(null);

  const startValues = useMemo<FormValues>(() => {
    const base = initial ?? defaultSettings(new Date());
    return {
      ...base,
      subjectId: subjects.find((s) => s.id === defaultSubjectId)?.id ?? subjects[0]?.id ?? "",
      startsAt: toDateTimeLocalValue(new Date(base.startsAt)),
      endsAt: toDateTimeLocalValue(new Date(base.endsAt)),
    };
  }, [initial, subjects, defaultSubjectId]);

  const isLocked = (field: keyof SettingsValues) =>
    lock === "all" ||
    (lock === "limited" && !(LIMITED_EDITABLE_FIELDS as readonly string[]).includes(field));

  // Locked fields are disabled (so not submitted); fill them back in from the stored values.
  const withLocked = (values: FormValues): FormValues => {
    if (lock === "none") return values;
    const merged = { ...values };
    for (const key of Object.keys(startValues) as (keyof FormValues)[]) {
      if (key !== "subjectId" && isLocked(key))
        (merged as Record<string, unknown>)[key] = startValues[key];
    }
    return merged;
  };

  const resolver: Resolver<FormValues> = async (raw) => {
    const values = withLocked(raw);
    const schema = mode === "create" ? createExamSchema : examSettingsSchema;
    const result = schema.safeParse(toInput(values, mode));
    if (result.success) return { values, errors: {} };
    const errors: FieldErrors<FormValues> = {};
    for (const issue of result.error.issues) {
      const path = issue.path.join(".");
      if (!get(errors, path)) set(errors, path, { type: issue.code, message: issue.message });
    }
    return { values: {}, errors };
  };

  const form = useForm<FormValues>({ defaultValues: startValues, resolver });
  const { register, formState } = form;
  const { errors } = formState;
  const durationMinutes = useWatch({ control: form.control, name: "durationMinutes" });
  const [moreOpen, setMoreOpen] = useState(false);
  const advancedError = ADVANCED_FIELDS.some((name) => errors[name]);

  const onSubmit = form.handleSubmit((values) => {
    setServerError(null);
    startTransition(async () => {
      const input = toInput(values, mode);
      const result =
        mode === "create"
          ? await createExamAction(input as Parameters<typeof createExamAction>[0])
          : await updateExamSettingsAction(examId!, input);
      if (!result.ok) {
        setServerError(result.error);
        for (const [path, messages] of Object.entries(result.fieldErrors ?? {})) {
          if (path !== "_form" && messages[0])
            form.setError(path as Path<FormValues>, { type: "server", message: messages[0] });
        }
        return;
      }
      toast.success(result.message ?? "Saved.");
      if (
        mode === "create" &&
        result.data &&
        typeof result.data === "object" &&
        "id" in result.data
      ) {
        router.push(`/teacher/exams/${String(result.data.id)}/edit`);
      } else {
        router.refresh();
      }
    });
  });

  const lockIcon = (field: keyof SettingsValues) =>
    isLocked(field) ? (
      <LockIcon className="ml-1 inline size-3.5 text-muted-foreground" aria-label="Locked" />
    ) : null;

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-6">
      {lock === "limited" ? (
        <p className="flex items-start gap-2 rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground">
          <LockIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
          Students have started this exam, so only the title, instructions, end time (extend only),
          attempts (increase only) and result settings can change.
        </p>
      ) : null}
      {serverError ? <FormAlert variant="error">{serverError}</FormAlert> : null}

      <FieldGroup>
        {mode === "create" ? (
          <Field data-invalid={errors.subjectId ? true : undefined}>
            <FieldLabel htmlFor={fid("subjectId")}>Class</FieldLabel>
            <NativeSelect id={fid("subjectId")} className="w-full" {...register("subjectId")}>
              {subjects.map((s) => (
                <NativeSelectOption key={s.id} value={s.id}>
                  {s.code} — {s.name}
                </NativeSelectOption>
              ))}
            </NativeSelect>
            <FieldDescription>
              The class this exam belongs to. It cannot change later.
            </FieldDescription>
            {errors.subjectId?.message ? <FieldError>{errors.subjectId.message}</FieldError> : null}
          </Field>
        ) : null}

        <Field data-invalid={errors.title ? true : undefined}>
          <FieldLabel htmlFor={fid("title")}>Title{lockIcon("title")}</FieldLabel>
          <Input
            id={fid("title")}
            maxLength={EXAM_LIMITS.titleMax}
            disabled={isLocked("title")}
            aria-invalid={errors.title ? true : undefined}
            placeholder="e.g. Quiz 2 — Normalisation"
            {...register("title")}
          />
          {errors.title?.message ? <FieldError>{errors.title.message}</FieldError> : null}
        </Field>

        <Field>
          <FieldLabel htmlFor={fid("instructions")}>
            Instructions for students (optional){lockIcon("instructions")}
          </FieldLabel>
          <Textarea
            id={fid("instructions")}
            rows={3}
            maxLength={EXAM_LIMITS.instructionsMax}
            disabled={isLocked("instructions")}
            {...register("instructions")}
          />
        </Field>

        <div className="grid gap-4 sm:grid-cols-3">
          <Field data-invalid={errors.startsAt ? true : undefined}>
            <FieldLabel htmlFor={fid("startsAt")}>Opens{lockIcon("startsAt")}</FieldLabel>
            <Input
              id={fid("startsAt")}
              type="datetime-local"
              disabled={isLocked("startsAt")}
              {...register("startsAt")}
            />
            {errors.startsAt?.message ? <FieldError>{errors.startsAt.message}</FieldError> : null}
          </Field>
          <Field data-invalid={errors.endsAt ? true : undefined}>
            <FieldLabel htmlFor={fid("endsAt")}>Closes{lockIcon("endsAt")}</FieldLabel>
            <Input
              id={fid("endsAt")}
              type="datetime-local"
              disabled={isLocked("endsAt")}
              {...register("endsAt")}
            />
            {errors.endsAt?.message ? <FieldError>{errors.endsAt.message}</FieldError> : null}
          </Field>
          <Field data-invalid={errors.durationMinutes ? true : undefined}>
            <FieldLabel htmlFor={fid("durationMinutes")}>
              Duration (minutes){lockIcon("durationMinutes")}
            </FieldLabel>
            <Input
              id={fid("durationMinutes")}
              inputMode="numeric"
              disabled={isLocked("durationMinutes")}
              {...register("durationMinutes")}
            />
            {errors.durationMinutes?.message ? (
              <FieldError>{errors.durationMinutes.message}</FieldError>
            ) : null}
          </Field>
        </div>
        <FieldDescription className="-mt-3">
          Times are in your timezone. A student who starts late gets whatever is left of the window,
          at most {durationMinutes || "…"} minutes.
        </FieldDescription>

        <div className="grid gap-4 sm:grid-cols-3">
          <Field data-invalid={errors.passMarks ? true : undefined}>
            <FieldLabel htmlFor={fid("passMarks")}>Pass mark{lockIcon("passMarks")}</FieldLabel>
            <Input
              id={fid("passMarks")}
              inputMode="decimal"
              disabled={isLocked("passMarks")}
              {...register("passMarks")}
            />
            {totalMarksHint ? (
              <FieldDescription>Out of {totalMarksHint} marks.</FieldDescription>
            ) : null}
            {errors.passMarks?.message ? <FieldError>{errors.passMarks.message}</FieldError> : null}
          </Field>
        </div>

        <details
          open={moreOpen || advancedError}
          onToggle={(event) => setMoreOpen(event.currentTarget.open)}
          className="group rounded-lg border px-4 py-3"
        >
          <summary className="cursor-pointer text-sm font-medium select-none">
            More settings (optional)
            <span className="ml-2 font-normal text-muted-foreground">
              shuffling, negative marks, attempts, when students see results
            </span>
          </summary>
          <div className="mt-4 flex flex-col gap-6">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field data-invalid={errors.negativeMarkPercent ? true : undefined}>
                <FieldLabel htmlFor={fid("negativeMarkPercent")}>
                  Negative marking (%){lockIcon("negativeMarkPercent")}
                </FieldLabel>
                <Input
                  id={fid("negativeMarkPercent")}
                  inputMode="decimal"
                  disabled={isLocked("negativeMarkPercent")}
                  {...register("negativeMarkPercent")}
                />
                <FieldDescription>
                  Deducted from a question&apos;s marks for a wrong answer. 0 = off.
                </FieldDescription>
                {errors.negativeMarkPercent?.message ? (
                  <FieldError>{errors.negativeMarkPercent.message}</FieldError>
                ) : null}
              </Field>
              <Field data-invalid={errors.maxAttempts ? true : undefined}>
                <FieldLabel htmlFor={fid("maxAttempts")}>
                  Attempts allowed{lockIcon("maxAttempts")}
                </FieldLabel>
                <Input
                  id={fid("maxAttempts")}
                  inputMode="numeric"
                  disabled={isLocked("maxAttempts")}
                  {...register("maxAttempts")}
                />
                {errors.maxAttempts?.message ? (
                  <FieldError>{errors.maxAttempts.message}</FieldError>
                ) : null}
              </Field>
            </div>

            <FieldSet>
              <FieldLegend variant="label">Delivery</FieldLegend>
              <div className="flex flex-col gap-2 text-sm">
                {(
                  [
                    ["shuffleQuestions", "Shuffle question order for each student"],
                    ["shuffleOptions", "Shuffle answer options for each student"],
                    [
                      "requireFullscreen",
                      "Ask students to stay in fullscreen (exits are logged, never auto-failed)",
                    ],
                  ] as const
                ).map(([name, label]) => (
                  <label key={name} className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      className="size-4 accent-primary"
                      disabled={isLocked(name)}
                      {...register(name)}
                    />
                    {label}
                    {lockIcon(name)}
                  </label>
                ))}
              </div>
            </FieldSet>

            <div className="grid gap-4 md:grid-cols-2">
              <FieldSet>
                <FieldLegend variant="label">Students see their result…</FieldLegend>
                <div className="flex flex-col gap-2 text-sm">
                  {RESULTS_VISIBILITIES.map((v) => (
                    <label key={v} className="flex items-center gap-2">
                      <input
                        type="radio"
                        value={v}
                        className="size-4 accent-primary"
                        disabled={isLocked("resultsVisibility")}
                        {...register("resultsVisibility")}
                      />
                      {RESULTS_VISIBILITY_LABEL[v]}
                    </label>
                  ))}
                </div>
              </FieldSet>
              <FieldSet>
                <FieldLegend variant="label">…and can review</FieldLegend>
                <div className="flex flex-col gap-2 text-sm">
                  {REVIEW_MODES.map((v) => (
                    <label key={v} className="flex items-center gap-2">
                      <input
                        type="radio"
                        value={v}
                        className="size-4 accent-primary"
                        disabled={isLocked("reviewMode")}
                        {...register("reviewMode")}
                      />
                      {REVIEW_MODE_LABEL[v]}
                    </label>
                  ))}
                </div>
              </FieldSet>
            </div>
          </div>
        </details>
      </FieldGroup>

      {lock !== "all" ? (
        <SubmitButton pending={pending} pendingLabel="Saving…" className="self-start">
          {mode === "create" ? "Next: write questions" : "Save settings"}
        </SubmitButton>
      ) : null}
    </form>
  );
}
