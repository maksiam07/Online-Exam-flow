import type { ResultsVisibility, ReviewMode } from "@/lib/exams/constants";

/**
 * When students may see results, and how much of their attempt they may review. Pure, so the
 * policy is unit-tested and the same everywhere (lists, detail pages, future exports/emails).
 */

export type ReleaseSettings = {
  resultsVisibility: ResultsVisibility;
  endsAt: Date;
  /** Set when the teacher releases results by hand. */
  resultsPublishedAt: Date | null;
};

export function isExamWindowOver(exam: { endsAt: Date }, now: Date): boolean {
  return now.getTime() >= exam.endsAt.getTime();
}

/** IMMEDIATE: at once. AFTER_CLOSE: when the window ends (or earlier if released). MANUAL: when released. */
export function isResultReleased(exam: ReleaseSettings, now: Date): boolean {
  switch (exam.resultsVisibility) {
    case "IMMEDIATE":
      return true;
    case "AFTER_CLOSE":
      return exam.resultsPublishedAt !== null || isExamWindowOver(exam, now);
    case "MANUAL":
      return exam.resultsPublishedAt !== null;
  }
}

/** When a not-yet-released result becomes visible on its own (null = when the teacher decides). */
export function automaticReleaseAt(exam: ReleaseSettings, now: Date): Date | null {
  if (isResultReleased(exam, now)) return null;
  return exam.resultsVisibility === "AFTER_CLOSE" ? exam.endsAt : null;
}

/** The teacher can release results that students cannot see yet. */
export function canReleaseResults(exam: ReleaseSettings, now: Date): boolean {
  return !isResultReleased(exam, now);
}

/** Withdrawing only makes sense while it would hide something again. */
export function canWithdrawResults(exam: ReleaseSettings, now: Date): boolean {
  if (exam.resultsPublishedAt === null) return false;
  if (exam.resultsVisibility === "MANUAL") return true;
  return exam.resultsVisibility === "AFTER_CLOSE" && !isExamWindowOver(exam, now);
}

export type ReviewAccess = {
  /** Score, percentage, pass/fail. */
  score: boolean;
  /** The student's own answers with marks per question and teacher feedback. */
  responses: boolean;
  /** Correct answers and explanations. */
  answerKey: boolean;
};

/**
 * Correct answers are shown only once the exam window is over, even in FULL review mode:
 * otherwise a student who finished early could pass the key to classmates still taking it.
 */
export function reviewAccess(input: {
  released: boolean;
  reviewMode: ReviewMode;
  windowOver: boolean;
}): ReviewAccess {
  if (!input.released) return { score: false, responses: false, answerKey: false };
  return {
    score: true,
    responses: input.reviewMode !== "NONE",
    answerKey: input.reviewMode === "FULL" && input.windowOver,
  };
}
