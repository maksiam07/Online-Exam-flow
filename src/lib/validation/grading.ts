import { z } from "zod";

export const GRADING_LIMITS = { feedback: 2000 } as const;

/**
 * A teacher's mark for one answer. Shared by the grading form and the Server Action.
 * The upper bound (the question's marks) is checked on the server, where it is known.
 */
export const manualGradeSchema = z.object({
  marks: z
    .string()
    .trim()
    .min(1, "Enter the marks.")
    .regex(/^\d{1,4}(\.\d{1,2})?$/, "Use a number like 3 or 2.5 (at most two decimals)."),
  feedback: z
    .string()
    .trim()
    .max(GRADING_LIMITS.feedback, `Feedback can be at most ${GRADING_LIMITS.feedback} characters.`),
});

export type ManualGradeInput = z.input<typeof manualGradeSchema>;

export const entityIdSchema = z.string().trim().min(1).max(64);
