import { z } from "zod";

export const groupInputSchema = z.object({
  name: z.string().trim().min(2, "Name the class (at least 2 characters)").max(100),
  code: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9][A-Za-z0-9_-]{1,29}$/, "2–30 letters, digits, - or _ (e.g. CSE-3A)")
    .transform((v) => v.toUpperCase()),
  description: z
    .string()
    .trim()
    .max(500)
    .optional()
    .transform((v) => (v ? v : undefined)),
  subjectId: z.preprocess((v) => (v === "" ? undefined : v), z.string().max(64).optional()),
});

export type GroupInput = z.input<typeof groupInputSchema>;
