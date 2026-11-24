import type { ResultsVisibility, ReviewMode } from "@/generated/prisma/enums";

export type { ResultsVisibility, ReviewMode };

export const RESULTS_VISIBILITIES = [
  "IMMEDIATE",
  "AFTER_CLOSE",
  "MANUAL",
] as const satisfies readonly ResultsVisibility[];
export const REVIEW_MODES = ["NONE", "RESPONSES", "FULL"] as const satisfies readonly ReviewMode[];

export const RESULTS_VISIBILITY_LABEL: Record<ResultsVisibility, string> = {
  IMMEDIATE: "Immediately after submitting",
  AFTER_CLOSE: "When the exam window closes",
  MANUAL: "When I release them",
};

export const REVIEW_MODE_LABEL: Record<ReviewMode, string> = {
  NONE: "Score only",
  RESPONSES: "Score and their own answers",
  FULL: "Score, answers, and (after the window closes) correct answers and explanations",
};

export const EXAM_LIMITS = {
  titleMax: 200,
  instructionsMax: 5000,
  durationMax: 600,
  attemptsMax: 10,
  ruleCountMax: 100,
  passMarksMax: 100_000,
} as const;
