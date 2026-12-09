import { z } from "zod";
import { normalizeAnswerText } from "@/lib/domain/text";
import { DIFFICULTIES, QUESTION_LIMITS as L, SCORING_MODES } from "@/lib/questions/constants";

/**
 * Validation for questions — the single schema used by the editor (client), the Server
 * Actions and the CSV/XLSX importer, so all three accept exactly the same questions.
 */

/** Marks: positive, at most 2 decimals, bounded. Accepts numbers or numeric strings. */
export const marksSchema = z.coerce
  .number({ message: "Enter a number" })
  .refine((v) => Number.isFinite(v), "Enter a number")
  .refine((v) => v > 0, "Marks must be greater than 0")
  .refine((v) => v <= L.marksMax, `Marks cannot exceed ${L.marksMax}`)
  .refine((v) => /^\d+(\.\d{1,2})?$/.test(String(v)), "Use at most 2 decimal places");

const finiteNumber = (label: string) =>
  z.coerce
    .number({ message: `${label} must be a number` })
    .refine((v) => Number.isFinite(v), `${label} must be a number`)
    .refine((v) => Math.abs(v) < 1e12, `${label} is too large`)
    .refine(
      (v) => /^-?\d+(\.\d{1,6})?$/.test(String(v)) || v === 0,
      `${label}: use at most 6 decimal places`,
    );

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Use at most ${max} characters`)
    .optional()
    .transform((v) => (v ? v : undefined));

export const optionInputSchema = z.object({
  /** Present when editing an existing option, so its id is preserved. */
  id: z.string().min(1).max(64).optional(),
  text: z.string().trim().min(1, "Option text is required").max(L.optionTextMax),
  isCorrect: z.boolean(),
});
export type OptionInput = z.infer<typeof optionInputSchema>;

const baseFields = {
  bankId: z.string().min(1, "Choose a question bank"),
  stem: z
    .string()
    .trim()
    .min(3, "Write the question (at least 3 characters)")
    .max(L.stemMax, `Use at most ${L.stemMax} characters`),
  explanation: optionalText(L.explanationMax),
  difficulty: z.enum(DIFFICULTIES),
  marks: marksSchema,
  topicIds: z
    .array(z.string().min(1))
    .max(L.topicsMax, `Pick at most ${L.topicsMax} topics`)
    .default([]),
  /** Picture uploaded beforehand through /api/question-images; omitted = no picture. */
  imageId: z
    .string()
    .trim()
    .max(64)
    .optional()
    .transform((v) => (v ? v : undefined)),
  imageAlt: optionalText(L.imageAltMax),
};

const optionsArray = z
  .array(optionInputSchema)
  .min(L.optionMin, `Add at least ${L.optionMin} options`)
  .max(L.optionMax, `Use at most ${L.optionMax} options`);

function refineOptions(
  options: OptionInput[],
  ctx: z.RefinementCtx,
  rule: "exactlyOne" | "atLeastOne",
): void {
  const correct = options.filter((o) => o.isCorrect).length;
  if (rule === "exactlyOne" && correct !== 1) {
    ctx.addIssue({
      code: "custom",
      path: ["options"],
      message: "Mark exactly one option as correct",
    });
  }
  if (rule === "atLeastOne" && correct < 1) {
    ctx.addIssue({
      code: "custom",
      path: ["options"],
      message: "Mark at least one option as correct",
    });
  }
  const seen = new Map<string, number>();
  options.forEach((option, index) => {
    const key = normalizeAnswerText(option.text);
    if (seen.has(key)) {
      ctx.addIssue({
        code: "custom",
        path: ["options", index, "text"],
        message: `Same text as option ${(seen.get(key) ?? 0) + 1}`,
      });
    } else {
      seen.set(key, index);
    }
  });
}

const singleChoice = z
  .object({ ...baseFields, type: z.literal("SINGLE_CHOICE"), options: optionsArray })
  .superRefine((q, ctx) => refineOptions(q.options, ctx, "exactlyOne"));

const multipleChoice = z
  .object({
    ...baseFields,
    type: z.literal("MULTIPLE_CHOICE"),
    options: optionsArray,
    scoringMode: z.enum(SCORING_MODES).default("PARTIAL"),
  })
  .superRefine((q, ctx) => refineOptions(q.options, ctx, "atLeastOne"));

const trueFalse = z.object({
  ...baseFields,
  type: z.literal("TRUE_FALSE"),
  correctAnswer: z.boolean({ message: "Choose whether the statement is true or false" }),
});

const shortAnswer = z
  .object({
    ...baseFields,
    type: z.literal("SHORT_ANSWER"),
    acceptedAnswers: z
      .array(
        z
          .string()
          .trim()
          .min(1)
          .max(L.acceptedAnswerMax, `Answers are at most ${L.acceptedAnswerMax} characters`),
      )
      .min(1, "Add at least one accepted answer")
      .max(L.acceptedAnswersMax, `Use at most ${L.acceptedAnswersMax} accepted answers`),
    caseSensitive: z.boolean().default(false),
  })
  .superRefine((q, ctx) => {
    const seen = new Set<string>();
    q.acceptedAnswers.forEach((answer, index) => {
      const key = normalizeAnswerText(answer, q.caseSensitive);
      if (seen.has(key)) {
        ctx.addIssue({
          code: "custom",
          path: ["acceptedAnswers", index],
          message: `"${answer}" is listed twice (answers are compared ${q.caseSensitive ? "" : "case-insensitively, "}ignoring extra spaces)`,
        });
      }
      seen.add(key);
    });
  });

const numeric = z.object({
  ...baseFields,
  type: z.literal("NUMERIC"),
  numericAnswer: finiteNumber("Answer"),
  tolerance: finiteNumber("Tolerance").refine((v) => v >= 0, "Tolerance cannot be negative"),
});

const essay = z.object({ ...baseFields, type: z.literal("ESSAY") });

export const questionInputSchema = z
  .discriminatedUnion("type", [
    singleChoice,
    multipleChoice,
    trueFalse,
    shortAnswer,
    numeric,
    essay,
  ])
  .superRefine((q, ctx) => {
    // A picture needs a description, so students using a screen reader get the same question.
    if (q.imageId && (!q.imageAlt || q.imageAlt.length < L.imageAltMin)) {
      ctx.addIssue({
        code: "custom",
        path: ["imageAlt"],
        message: "Describe the picture (at least 3 characters) for students who cannot see it",
      });
    }
  });
export type QuestionInput = z.output<typeof questionInputSchema>;
export type QuestionInputRaw = z.input<typeof questionInputSchema>;

// ───────────────────────────── Banks & topics ─────────────────────────────

export const bankInputSchema = z.object({
  name: z.string().trim().min(2, "Name the bank (at least 2 characters)").max(100),
  description: optionalText(500),
  subjectId: z.string().min(1, "Choose a subject"),
  visibility: z.enum(["PRIVATE", "SHARED"]),
});
export type BankInput = z.output<typeof bankInputSchema>;
export type BankInputRaw = z.input<typeof bankInputSchema>;

export const topicNameSchema = z
  .string()
  .trim()
  .min(1, "Topic name is required")
  .max(L.topicNameMax, `Topic names are at most ${L.topicNameMax} characters`)
  .transform((v) => v.replace(/\s+/g, " "));

export const topicInputSchema = z.object({ subjectId: z.string().min(1), name: topicNameSchema });
