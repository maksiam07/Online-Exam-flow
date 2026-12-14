/**
 * How a result reads while the teacher is still marking. A provisional result counts only the
 * marks given so far (written answers wait for the teacher), so "0 / 10" and "Not passed" would
 * be wrong for it. Marks only go up while marking, so a provisional pass already stands.
 */

import type { GradeOutcome } from "@/lib/domain/grading";

export type ResultOutcome = "PASSED" | "NOT_PASSED" | "WAITING";

export const OUTCOME_LABEL: Record<ResultOutcome, string> = {
  PASSED: "Passed",
  NOT_PASSED: "Not passed",
  WAITING: "Waiting for marking",
};

export function resultOutcome(result: {
  passed: boolean;
  status: "PROVISIONAL" | "FINAL";
}): ResultOutcome {
  if (result.passed) return "PASSED";
  return result.status === "PROVISIONAL" ? "WAITING" : "NOT_PASSED";
}

/** The score of a provisional result: "6 / 10 so far", or "Not marked yet" while it is 0. */
export function provisionalScoreText(score: string, maxScore: string): string {
  return Number(score) === 0 ? "Not marked yet" : `${score} / ${maxScore} so far`;
}

export type OutcomeCounts = Record<GradeOutcome, number>;

export function countOutcomes(outcomes: readonly GradeOutcome[]): OutcomeCounts {
  const counts: OutcomeCounts = { CORRECT: 0, PARTIAL: 0, INCORRECT: 0, UNANSWERED: 0, PENDING: 0 };
  for (const outcome of outcomes) counts[outcome] += 1;
  return counts;
}

/**
 * "4 correct · 1 partly correct · 0 incorrect · 0 not answered · 1 waiting for marking": every
 * question is counted once; the partly correct and waiting parts appear only when there are any.
 */
export function breakdownText(c: OutcomeCounts): string {
  return [
    `${c.CORRECT} correct`,
    c.PARTIAL > 0 ? `${c.PARTIAL} partly correct` : null,
    `${c.INCORRECT} incorrect`,
    `${c.UNANSWERED} not answered`,
    c.PENDING > 0 ? `${c.PENDING} waiting for marking` : null,
  ]
    .filter(Boolean)
    .join(" · ");
}
