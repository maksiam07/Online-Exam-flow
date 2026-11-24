import { z } from "zod";
import { DIFFICULTIES, QUESTION_TYPES } from "@/lib/questions/constants";
import { EXAM_LIMITS as L, RESULTS_VISIBILITIES, REVIEW_MODES } from "@/lib/exams/constants";
import { marksSchema } from "./question";

/** ISO-8601 timestamp with zone (the browser converts its local datetime-local value). */
const instant = z.iso
  .datetime({ offset: true, message: "Enter a valid date and time" })
  .transform((value) => new Date(value));

const twoDecimals = (v: number) => /^\d+(\.\d{1,2})?$/.test(String(v));

const blankToUndefined = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : v);

const settingsShape = {
  title: z.string().trim().min(3, "Give the exam a title (at least 3 characters)").max(L.titleMax),
  instructions: z
    .string()
    .trim()
    .max(L.instructionsMax)
    .optional()
    .transform((v) => (v ? v : undefined)),
  durationMinutes: z.coerce
    .number({ message: "Enter a number of minutes" })
    .int("Use whole minutes")
    .min(1, "At least 1 minute")
    .max(L.durationMax, `At most ${L.durationMax} minutes`),
  startsAt: instant,
  endsAt: instant,
  passMarks: z.coerce
    .number({ message: "Enter a number" })
    .min(0, "Cannot be negative")
    .max(L.passMarksMax)
    .refine(twoDecimals, "Use at most 2 decimal places"),
  negativeMarkPercent: z.coerce
    .number({ message: "Enter a number" })
    .min(0, "Cannot be negative")
    .max(100, "At most 100%")
    .refine(twoDecimals, "Use at most 2 decimal places"),
  shuffleQuestions: z.boolean(),
  shuffleOptions: z.boolean(),
  requireFullscreen: z.boolean(),
  maxAttempts: z.coerce
    .number()
    .int()
    .min(1, "At least 1 attempt")
    .max(L.attemptsMax, `At most ${L.attemptsMax}`),
  resultsVisibility: z.enum(RESULTS_VISIBILITIES),
  reviewMode: z.enum(REVIEW_MODES),
};

type SettingsOutput = z.output<z.ZodObject<typeof settingsShape>>;

function refineWindow(
  s: Pick<SettingsOutput, "startsAt" | "endsAt" | "durationMinutes">,
  ctx: z.RefinementCtx,
) {
  // Zod 4 runs object refinements even when a field already failed; skip the cross-field
  // check then (the field error is reported on its own).
  if (
    !(s.startsAt instanceof Date) ||
    !(s.endsAt instanceof Date) ||
    typeof s.durationMinutes !== "number"
  )
    return;
  if (s.endsAt.getTime() <= s.startsAt.getTime()) {
    ctx.addIssue({
      code: "custom",
      path: ["endsAt"],
      message: "The window must end after it starts",
    });
    return;
  }
  const windowMinutes = (s.endsAt.getTime() - s.startsAt.getTime()) / 60_000;
  if (windowMinutes < s.durationMinutes) {
    ctx.addIssue({
      code: "custom",
      path: ["endsAt"],
      message: `The window (${Math.floor(windowMinutes)} min) is shorter than the exam duration (${s.durationMinutes} min)`,
    });
  }
}

export const examSettingsSchema = z.object(settingsShape).superRefine(refineWindow);
export type ExamSettings = z.output<typeof examSettingsSchema>;
export type ExamSettingsInput = z.input<typeof examSettingsSchema>;

export const createExamSchema = z
  .object({ ...settingsShape, subjectId: z.string().min(1, "Choose a subject") })
  .superRefine(refineWindow);
export type CreateExamInput = z.input<typeof createExamSchema>;

/** "Draw `count` questions matching these filters; each is worth `marksEach`." */
export const examRuleSchema = z.object({
  count: z.coerce
    .number({ message: "Enter a number" })
    .int("Use a whole number")
    .min(1, "At least 1")
    .max(L.ruleCountMax, `At most ${L.ruleCountMax}`),
  marksEach: marksSchema,
  bankId: z.preprocess(blankToUndefined, z.string().max(64).optional()),
  topicId: z.preprocess(blankToUndefined, z.string().max(64).optional()),
  difficulty: z.preprocess(blankToUndefined, z.enum(DIFFICULTIES).optional()),
  type: z.preprocess(blankToUndefined, z.enum(QUESTION_TYPES).optional()),
});
export type ExamRuleInput = z.input<typeof examRuleSchema>;

export const examRuleUpdateSchema = examRuleSchema.pick({ count: true, marksEach: true });

export const examIdListSchema = z.array(z.string().min(1).max(64)).min(1).max(200);
