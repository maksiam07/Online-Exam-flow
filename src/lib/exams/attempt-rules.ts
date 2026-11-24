import { z } from "zod";
import type { ExamPhase } from "./phase";

export type StartCheck =
  | { ok: true }
  | {
      ok: false;
      reason: "NOT_OPEN_YET" | "CLOSED" | "NO_ATTEMPTS_LEFT" | "IN_PROGRESS";
      message: string;
    };

/** Whether a student may start a new attempt now. (Assignment is checked by the query.) */
export function canStartAttempt(input: {
  phase: ExamPhase;
  attemptsUsed: number;
  maxAttempts: number;
  hasActiveAttempt: boolean;
}): StartCheck {
  if (input.hasActiveAttempt) {
    return {
      ok: false,
      reason: "IN_PROGRESS",
      message: "You already have an attempt in progress — resume it.",
    };
  }
  if (input.phase === "SCHEDULED" || input.phase === "DRAFT") {
    return { ok: false, reason: "NOT_OPEN_YET", message: "This exam has not opened yet." };
  }
  if (input.phase !== "OPEN")
    return { ok: false, reason: "CLOSED", message: "This exam has closed." };
  if (input.attemptsUsed >= input.maxAttempts) {
    return {
      ok: false,
      reason: "NO_ATTEMPTS_LEFT",
      message: "You have used all your attempts for this exam.",
    };
  }
  return { ok: true };
}

/** One autosave request: several answers, each with the client's monotonic revision. */
export const saveBatchSchema = z.object({
  answers: z
    .array(
      z.object({
        answerId: z.string().min(1).max(64),
        revision: z.number().int().min(0).max(1_000_000_000),
        response: z.unknown(),
        flagged: z.boolean(),
        /** Cumulative time on this question, as measured by the browser. */
        timeSpentMs: z
          .number()
          .int()
          .min(0)
          .max(24 * 60 * 60 * 1000),
      }),
    )
    .max(200),
});
export type SaveBatch = z.infer<typeof saveBatchSchema>;

export const proctorBatchSchema = z.object({
  events: z
    .array(
      z.object({
        type: z.enum(["TAB_HIDDEN", "WINDOW_BLUR", "FULLSCREEN_EXIT"]),
        occurredAt: z.iso.datetime(),
        awayMs: z
          .number()
          .int()
          .min(0)
          .max(24 * 60 * 60 * 1000)
          .optional(),
        questionPosition: z.number().int().min(0).max(1000).optional(),
      }),
    )
    .min(1)
    .max(50),
});
export type ProctorBatch = z.infer<typeof proctorBatchSchema>;

/** Hard cap so a misbehaving client cannot flood the table. */
export const MAX_PROCTOR_EVENTS_PER_ATTEMPT = 500;
