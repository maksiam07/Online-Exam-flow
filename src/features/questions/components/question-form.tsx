"use client";

import { PlusIcon, Trash2Icon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  get,
  set,
  useFieldArray,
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
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
import { Textarea } from "@/components/ui/textarea";
import {
  DIFFICULTIES,
  DIFFICULTY_LABEL,
  QUESTION_LIMITS,
  QUESTION_TYPES,
  QUESTION_TYPE_HINT,
  QUESTION_TYPE_LABEL,
  SCORING_MODE_LABEL,
  SCORING_MODES,
} from "@/lib/questions/constants";
import { questionInputSchema } from "@/lib/validation/question";
import { cn } from "@/lib/utils";
import { saveExamQuestionAction } from "@/features/exams/actions";
import { createQuestionAction, createTopicAction, updateQuestionAction } from "../actions";
import { draftToInput, emptyDraft, inputPathToDraftPath, type QuestionDraft } from "../draft";
import { QuestionImageField } from "./question-image-field";
import type { OwnBank, TaughtSubject } from "../queries";

/** Validates the draft with the same schema the server uses, reporting errors on form fields. */
const questionResolver: Resolver<QuestionDraft> = async (values) => {
  const result = questionInputSchema.safeParse(draftToInput(values));
  if (result.success) return { values, errors: {} };
  const errors: FieldErrors<QuestionDraft> = {};
  for (const issue of result.error.issues) {
    const path = inputPathToDraftPath(issue.path);
    if (!get(errors, path)) set(errors, path, { type: issue.code, message: issue.message });
  }
  return { values: {}, errors };
};

const LETTERS = "ABCDEFGH";

export function QuestionForm({
  mode,
  questionId,
  initial,
  banks,
  subjects,
  examId,
}: {
  mode: "create" | "edit";
  questionId?: string;
  initial: QuestionDraft;
  banks: OwnBank[];
  subjects: TaughtSubject[];
  /** Set when the question is written inside an exam: no bank or topics, saves into the exam. */
  examId?: string;
}) {
  const router = useRouter();
  const fid = useFieldId();
  const [pending, startTransition] = useTransition();
  const [serverError, setServerError] = useState<string | null>(null);
  const [addedTopics, setAddedTopics] = useState<
    Array<{ id: string; name: string; subjectId: string }>
  >([]);
  const [newTopic, setNewTopic] = useState("");
  const [topicPending, startTopicTransition] = useTransition();

  const form = useForm<QuestionDraft>({ defaultValues: initial, resolver: questionResolver });
  const { register, control, setValue, getValues, formState } = form;
  const { errors, isSubmitted } = formState;
  const options = useFieldArray({ control, name: "options" });

  const type = useWatch({ control, name: "type" });
  const bankId = useWatch({ control, name: "bankId" });
  const topicIds = useWatch({ control, name: "topicIds" });
  const watchedOptions = useWatch({ control, name: "options" });
  const imageId = useWatch({ control, name: "imageId" });

  const bank = banks.find((b) => b.id === bankId);
  const subject = subjects.find((s) => s.id === bank?.subjectId);
  const topics = [
    ...(subject?.topics ?? []),
    ...addedTopics.filter(
      (t) => t.subjectId === subject?.id && !subject.topics.some((s) => s.id === t.id),
    ),
  ];

  const isChoice = type === "SINGLE_CHOICE" || type === "MULTIPLE_CHOICE";
  const validateOpts = { shouldDirty: true, shouldValidate: isSubmitted } as const;

  const markOnlyCorrect = (index: number) => {
    getValues("options").forEach((_, i) =>
      setValue(`options.${i}.isCorrect`, i === index, validateOpts),
    );
  };

  const toggleTopic = (id: string) => {
    const current = getValues("topicIds");
    setValue(
      "topicIds",
      current.includes(id) ? current.filter((t) => t !== id) : [...current, id],
      validateOpts,
    );
  };

  const addTopic = () => {
    const name = newTopic.trim();
    if (!name || !subject) return;
    startTopicTransition(async () => {
      const result = await createTopicAction({ subjectId: subject.id, name });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setAddedTopics((prev) => [...prev, { ...result.data, subjectId: subject.id }]);
      if (!getValues("topicIds").includes(result.data.id)) toggleTopic(result.data.id);
      setNewTopic("");
      toast.success(result.message ?? "Topic added.");
    });
  };

  const submit = (addAnother: boolean) =>
    form.handleSubmit((values) => {
      setServerError(null);
      startTransition(async () => {
        const input = draftToInput(values);
        const result = examId
          ? await saveExamQuestionAction(
              examId,
              mode === "edit" ? (questionId ?? null) : null,
              input,
            )
          : mode === "edit" && questionId
            ? await updateQuestionAction(questionId, input)
            : await createQuestionAction(input);
        if (!result.ok) {
          setServerError(result.error);
          for (const [path, messages] of Object.entries(result.fieldErrors ?? {})) {
            if (path === "_form" || !messages[0]) continue;
            form.setError(inputPathToDraftPath(path.split(".")) as Path<QuestionDraft>, {
              type: "server",
              message: messages[0],
            });
          }
          return;
        }
        toast.success(result.message ?? "Saved.");
        if (addAnother) {
          form.reset({
            ...emptyDraft(values.bankId),
            type: values.type,
            difficulty: values.difficulty,
            marks: values.marks,
            topicIds: values.topicIds,
          });
          window.scrollTo({ top: 0, behavior: "smooth" });
          document.getElementById(fid("stem"))?.focus();
        } else {
          router.push(
            examId ? `/teacher/exams/${examId}/edit` : `/teacher/questions/${result.data.id}`,
          );
          router.refresh();
        }
      });
    });

  const optionsRootError = errors.options?.root?.message ?? errors.options?.message;

  return (
    <form
      onSubmit={submit(false)}
      noValidate
      className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]"
    >
      <div className="flex min-w-0 flex-col gap-6">
        {serverError ? <FormAlert variant="error">{serverError}</FormAlert> : null}

        <Card>
          <CardHeader>
            <CardTitle>
              <h2>Question type</h2>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <FieldSet>
              <FieldLegend className="sr-only">Question type</FieldLegend>
              <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {QUESTION_TYPES.map((t) => (
                  <label
                    key={t}
                    className="flex cursor-pointer gap-3 rounded-lg border p-3 has-checked:border-primary has-checked:bg-primary/5 has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
                  >
                    <input
                      type="radio"
                      value={t}
                      className="mt-0.5 size-4 accent-primary"
                      {...register("type", {
                        onChange: (event: React.ChangeEvent<HTMLInputElement>) => {
                          // A single-choice question may keep only one correct option.
                          if (event.target.value === "SINGLE_CHOICE") {
                            const opts = getValues("options");
                            const first = Math.max(
                              0,
                              opts.findIndex((o) => o.isCorrect),
                            );
                            markOnlyCorrect(first);
                          }
                        },
                      })}
                    />
                    <span>
                      <span className="block text-sm font-medium">{QUESTION_TYPE_LABEL[t]}</span>
                      <span className="block text-xs text-muted-foreground">
                        {QUESTION_TYPE_HINT[t]}
                      </span>
                    </span>
                  </label>
                ))}
              </div>
            </FieldSet>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>
              <h2>Question</h2>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <FieldGroup>
              <Field data-invalid={errors.stem ? true : undefined}>
                <FieldLabel htmlFor={fid("stem")}>Question text</FieldLabel>
                <Textarea
                  id={fid("stem")}
                  rows={4}
                  maxLength={QUESTION_LIMITS.stemMax}
                  aria-invalid={errors.stem ? true : undefined}
                  placeholder={
                    type === "TRUE_FALSE"
                      ? "Write a statement students judge as true or false"
                      : "Write the question"
                  }
                  {...register("stem")}
                />
                {errors.stem?.message ? <FieldError>{errors.stem.message}</FieldError> : null}
              </Field>

              <QuestionImageField
                imageId={imageId}
                onImageChange={(id) => {
                  setValue("imageId", id, validateOpts);
                  if (!id) setValue("imageAlt", "", validateOpts);
                }}
                altRegistration={register("imageAlt")}
                altError={errors.imageAlt?.message}
              />

              {isChoice ? (
                <FieldSet>
                  <FieldLegend variant="label">
                    Options{" "}
                    <span className="font-normal text-muted-foreground">
                      (
                      {type === "SINGLE_CHOICE"
                        ? "select the one correct answer"
                        : "tick every correct answer"}
                      )
                    </span>
                  </FieldLegend>
                  <ol className="flex flex-col gap-2">
                    {options.fields.map((field, index) => {
                      const textError = errors.options?.[index]?.text?.message;
                      const label = LETTERS[index] ?? String(index + 1);
                      return (
                        <li key={field.id} className="flex items-start gap-2">
                          <span
                            className="mt-2 w-5 text-sm font-medium text-muted-foreground"
                            aria-hidden
                          >
                            {label}
                          </span>
                          {/* Distinct keys: React must not reuse the controlled radio as the uncontrolled checkbox. */}
                          {type === "SINGLE_CHOICE" ? (
                            <input
                              key="single"
                              type="radio"
                              name="correct-option"
                              checked={watchedOptions[index]?.isCorrect ?? false}
                              onChange={() => markOnlyCorrect(index)}
                              aria-label={`Option ${label} is the correct answer`}
                              className="mt-2.5 size-4 shrink-0 accent-primary"
                            />
                          ) : (
                            <input
                              key="multiple"
                              type="checkbox"
                              aria-label={`Option ${label} is correct`}
                              className="mt-2.5 size-4 shrink-0 accent-primary"
                              {...register(`options.${index}.isCorrect`)}
                            />
                          )}
                          <div className="flex min-w-0 flex-1 flex-col gap-1">
                            <Input
                              aria-label={`Option ${label} text`}
                              aria-invalid={textError ? true : undefined}
                              maxLength={QUESTION_LIMITS.optionTextMax}
                              {...register(`options.${index}.text`)}
                            />
                            {textError ? <FieldError>{textError}</FieldError> : null}
                          </div>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => options.remove(index)}
                            disabled={options.fields.length <= QUESTION_LIMITS.optionMin}
                            aria-label={`Remove option ${label}`}
                          >
                            <Trash2Icon />
                          </Button>
                        </li>
                      );
                    })}
                  </ol>
                  {optionsRootError ? <FieldError>{optionsRootError}</FieldError> : null}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="self-start"
                    disabled={options.fields.length >= QUESTION_LIMITS.optionMax}
                    onClick={() => options.append({ text: "", isCorrect: false })}
                  >
                    <PlusIcon aria-hidden /> Add option
                  </Button>
                </FieldSet>
              ) : null}

              {type === "MULTIPLE_CHOICE" ? (
                <FieldSet>
                  <FieldLegend variant="label">Scoring</FieldLegend>
                  <div className="flex flex-wrap gap-4">
                    {SCORING_MODES.map((m) => (
                      <label key={m} className="flex items-center gap-2 text-sm">
                        <input
                          type="radio"
                          value={m}
                          className="size-4 accent-primary"
                          {...register("scoringMode")}
                        />
                        {SCORING_MODE_LABEL[m]}
                      </label>
                    ))}
                  </div>
                  <FieldDescription>
                    Partial credit awards (correct picked ÷ all correct − wrong picked ÷ all wrong)
                    × marks, never below 0.
                  </FieldDescription>
                </FieldSet>
              ) : null}

              {type === "TRUE_FALSE" ? (
                <FieldSet>
                  <FieldLegend variant="label">The statement is…</FieldLegend>
                  <div className="flex gap-4">
                    {(["true", "false"] as const).map((v) => (
                      <label key={v} className="flex items-center gap-2 text-sm">
                        <input
                          type="radio"
                          value={v}
                          className="size-4 accent-primary"
                          {...register("trueFalseAnswer")}
                        />
                        {v === "true" ? "True" : "False"}
                      </label>
                    ))}
                  </div>
                  {errors.trueFalseAnswer?.message ? (
                    <FieldError>{errors.trueFalseAnswer.message}</FieldError>
                  ) : null}
                </FieldSet>
              ) : null}

              {type === "SHORT_ANSWER" ? (
                <>
                  <Field data-invalid={errors.acceptedAnswersText ? true : undefined}>
                    <FieldLabel htmlFor={fid("acceptedAnswersText")}>Accepted answers</FieldLabel>
                    <Textarea
                      id={fid("acceptedAnswersText")}
                      rows={4}
                      placeholder={"One answer per line, e.g.\nprimary key\nPK"}
                      aria-invalid={errors.acceptedAnswersText ? true : undefined}
                      {...register("acceptedAnswersText")}
                    />
                    <FieldDescription>
                      One per line. Answers are compared after trimming and collapsing spaces.
                    </FieldDescription>
                    {errors.acceptedAnswersText?.message ? (
                      <FieldError>{errors.acceptedAnswersText.message}</FieldError>
                    ) : null}
                  </Field>
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      className="size-4 accent-primary"
                      {...register("caseSensitive")}
                    />
                    Case-sensitive (e.g. chemical formulas such as NaCl)
                  </label>
                </>
              ) : null}

              {type === "NUMERIC" ? (
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field data-invalid={errors.numericAnswer ? true : undefined}>
                    <FieldLabel htmlFor={fid("numericAnswer")}>Correct answer</FieldLabel>
                    <Input
                      id={fid("numericAnswer")}
                      inputMode="decimal"
                      aria-invalid={errors.numericAnswer ? true : undefined}
                      {...register("numericAnswer")}
                    />
                    {errors.numericAnswer?.message ? (
                      <FieldError>{errors.numericAnswer.message}</FieldError>
                    ) : null}
                  </Field>
                  <Field data-invalid={errors.tolerance ? true : undefined}>
                    <FieldLabel htmlFor={fid("tolerance")}>Tolerance (±)</FieldLabel>
                    <Input
                      id={fid("tolerance")}
                      inputMode="decimal"
                      aria-invalid={errors.tolerance ? true : undefined}
                      {...register("tolerance")}
                    />
                    <FieldDescription>
                      Correct when |student answer − correct answer| ≤ tolerance.
                    </FieldDescription>
                    {errors.tolerance?.message ? (
                      <FieldError>{errors.tolerance.message}</FieldError>
                    ) : null}
                  </Field>
                </div>
              ) : null}

              {type === "ESSAY" ? (
                <p className="rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground">
                  Written answers are not auto-graded: students type their answer or upload photos
                  of their handwritten pages, and you mark them under Grading.
                </p>
              ) : null}

              <Field data-invalid={errors.explanation ? true : undefined}>
                <FieldLabel htmlFor={fid("explanation")}>
                  {type === "ESSAY"
                    ? "Model answer / grading notes (optional)"
                    : "Explanation (optional)"}
                </FieldLabel>
                <Textarea
                  id={fid("explanation")}
                  rows={3}
                  maxLength={QUESTION_LIMITS.explanationMax}
                  {...register("explanation")}
                />
                <FieldDescription>
                  Shown to students only when the exam allows full review.
                </FieldDescription>
                {errors.explanation?.message ? (
                  <FieldError>{errors.explanation.message}</FieldError>
                ) : null}
              </Field>
            </FieldGroup>
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-col gap-6">
        {examId ? (
          <Card>
            <CardHeader>
              <CardTitle>
                <h2>Marks</h2>
              </CardTitle>
              <CardDescription>What this question is worth in the exam.</CardDescription>
            </CardHeader>
            <CardContent>
              <Field data-invalid={errors.marks ? true : undefined}>
                <FieldLabel htmlFor={fid("marks")}>Marks</FieldLabel>
                <Input
                  id={fid("marks")}
                  inputMode="decimal"
                  aria-invalid={errors.marks ? true : undefined}
                  {...register("marks")}
                />
                {errors.marks?.message ? <FieldError>{errors.marks.message}</FieldError> : null}
              </Field>
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardHeader>
              <CardTitle>
                <h2>Details</h2>
              </CardTitle>
              <CardDescription>Used for filtering and random exam rules.</CardDescription>
            </CardHeader>
            <CardContent>
              <FieldGroup>
                <Field data-invalid={errors.bankId ? true : undefined}>
                  <FieldLabel htmlFor={fid("bankId")}>Question bank</FieldLabel>
                  <NativeSelect
                    id={fid("bankId")}
                    className="w-full"
                    aria-invalid={errors.bankId ? true : undefined}
                    {...register("bankId", {
                      onChange: (event: React.ChangeEvent<HTMLSelectElement>) => {
                        // Topics belong to a subject: drop the ones the new bank's subject does not have.
                        const nextBank = banks.find((b) => b.id === event.target.value);
                        const allowed = new Set(
                          [
                            ...(subjects.find((s) => s.id === nextBank?.subjectId)?.topics ?? []),
                            ...addedTopics.filter((t) => t.subjectId === nextBank?.subjectId),
                          ].map((t) => t.id),
                        );
                        setValue(
                          "topicIds",
                          getValues("topicIds").filter((id) => allowed.has(id)),
                        );
                      },
                    })}
                  >
                    <NativeSelectOption value="">Choose a bank…</NativeSelectOption>
                    {banks.map((b) => (
                      <NativeSelectOption key={b.id} value={b.id}>
                        {b.subject.code} · {b.name}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                  {errors.bankId?.message ? <FieldError>{errors.bankId.message}</FieldError> : null}
                </Field>

                <div className="grid grid-cols-2 gap-4">
                  <Field data-invalid={errors.marks ? true : undefined}>
                    <FieldLabel htmlFor={fid("marks")}>Marks</FieldLabel>
                    <Input
                      id={fid("marks")}
                      inputMode="decimal"
                      aria-invalid={errors.marks ? true : undefined}
                      {...register("marks")}
                    />
                    {errors.marks?.message ? <FieldError>{errors.marks.message}</FieldError> : null}
                  </Field>
                  <Field>
                    <FieldLabel htmlFor={fid("difficulty")}>Difficulty</FieldLabel>
                    <NativeSelect
                      id={fid("difficulty")}
                      className="w-full"
                      {...register("difficulty")}
                    >
                      {DIFFICULTIES.map((d) => (
                        <NativeSelectOption key={d} value={d}>
                          {DIFFICULTY_LABEL[d]}
                        </NativeSelectOption>
                      ))}
                    </NativeSelect>
                  </Field>
                </div>

                <FieldSet>
                  <FieldLegend variant="label">Topics</FieldLegend>
                  {!subject ? (
                    <FieldDescription>
                      Choose a bank to see its subject&apos;s topics.
                    </FieldDescription>
                  ) : (
                    <>
                      {topics.length === 0 ? (
                        <FieldDescription>
                          No topics yet for {subject.code}. Add one below.
                        </FieldDescription>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          {topics.map((t) => {
                            const checked = topicIds.includes(t.id);
                            return (
                              <label
                                key={t.id}
                                className={cn(
                                  "cursor-pointer rounded-full border px-3 py-1 text-sm transition-colors has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
                                  checked
                                    ? "border-primary bg-primary text-primary-foreground"
                                    : "hover:bg-muted",
                                )}
                              >
                                <input
                                  type="checkbox"
                                  className="sr-only"
                                  checked={checked}
                                  onChange={() => toggleTopic(t.id)}
                                />
                                {t.name}
                              </label>
                            );
                          })}
                        </div>
                      )}
                      {errors.topicIds?.message ? (
                        <FieldError>{errors.topicIds.message}</FieldError>
                      ) : null}
                      <div className="flex gap-2">
                        <Input
                          aria-label="New topic name"
                          placeholder="New topic"
                          value={newTopic}
                          maxLength={QUESTION_LIMITS.topicNameMax}
                          onChange={(e) => setNewTopic(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              addTopic();
                            }
                          }}
                        />
                        <Button
                          type="button"
                          variant="outline"
                          onClick={addTopic}
                          disabled={topicPending || !newTopic.trim()}
                        >
                          Add
                        </Button>
                      </div>
                    </>
                  )}
                </FieldSet>
              </FieldGroup>
            </CardContent>
          </Card>
        )}

        <div className="flex flex-col gap-2 lg:sticky lg:top-20">
          <SubmitButton pending={pending} pendingLabel="Saving…">
            {mode === "edit" ? "Save changes" : examId ? "Add to exam" : "Save question"}
          </SubmitButton>
          {mode === "create" ? (
            <Button type="button" variant="outline" disabled={pending} onClick={submit(true)}>
              Save and add another
            </Button>
          ) : null}
          <Button type="button" variant="ghost" onClick={() => router.back()}>
            Cancel
          </Button>
        </div>
      </div>
    </form>
  );
}
