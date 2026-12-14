/**
 * How a result reads while the teacher is still marking. A provisional result counts only the
 * marks given so far (written answers wait for the teacher), so "0 / 10" and "Not passed" would
 * be wrong for it. Marks only go up while marking, so a provisional pass already stands.
 */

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
