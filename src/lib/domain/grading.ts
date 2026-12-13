import { isWithinTolerance, parseDecimal, parseNumericAnswer } from "./decimal";
import { percentOf, sumCents } from "./marks";
import { normalizeAnswerText } from "./text";

/**
 * The grading engine. Pure functions only: no database, no clock, no framework. It reads the
 * question snapshot frozen at publish (so later bank edits never change a grade) and works in
 * integer hundredths of a mark ("cents"), so totals are exact.
 *
 * Rules (docs/PLAN.md, "Grading rules"):
 *  - blank answers score 0 and are never penalised;
 *  - a wrong, non-blank answer costs `negativeMarkPercent` of the question's marks;
 *  - multiple choice in PARTIAL mode scores max(0, c/C − w/W) × marks, and a result of 0
 *    counts as wrong (so the penalty applies);
 *  - essays (written answers) wait for a teacher; the result stays provisional until they are
 *    graded. Photos of handwritten pages count as an answer even when nothing was typed;
 *  - the attempt total is floored at 0.
 */

export type GradableQuestion = {
  type: "SINGLE_CHOICE" | "MULTIPLE_CHOICE" | "TRUE_FALSE" | "SHORT_ANSWER" | "NUMERIC" | "ESSAY";
  scoringMode: "ALL_OR_NOTHING" | "PARTIAL";
  options: ReadonlyArray<{ id: string; isCorrect: boolean }>;
  acceptedAnswers: readonly string[];
  caseSensitive: boolean;
  numericAnswer: string | null;
  tolerance: string | null;
};

export type GradableResponse =
  | { kind: "choice"; optionIds: readonly string[] }
  | { kind: "text"; text: string }
  | { kind: "number"; value: string }
  | null;

export type AutoGrade =
  { status: "AUTO"; awardedCents: number } | { status: "PENDING_MANUAL"; awardedCents: null };

export type GradeOutcome = "CORRECT" | "PARTIAL" | "INCORRECT" | "UNANSWERED" | "PENDING";

/** a / b rounded half up, for non-negative integers. */
function divRoundHalfUp(numerator: number, denominator: number): number {
  return Math.floor((2 * numerator + denominator) / (2 * denominator));
}

/**
 * Marks deducted for a wrong answer. `percentHundredths` is the exam's negative-mark
 * percentage in hundredths of a percent (25% → 2500), as stored with two decimals.
 */
export function penaltyCents(marksCents: number, percentHundredths: number): number {
  if (percentHundredths <= 0) return 0;
  return divRoundHalfUp(marksCents * percentHundredths, 10_000);
}

/** Evidence of an answer besides the response: photos of handwritten pages (written answers). */
export type AnswerExtras = { photoCount?: number };

/** Answered = a non-blank response, or (for written answers) at least one photo. */
export function isAnswered(response: GradableResponse, extras: AnswerExtras = {}): boolean {
  return isAnsweredResponse(response) || (extras.photoCount ?? 0) > 0;
}

export function isAnsweredResponse(response: GradableResponse): boolean {
  if (!response) return false;
  switch (response.kind) {
    case "choice":
      return response.optionIds.length > 0;
    case "text":
      return response.text.trim().length > 0;
    case "number":
      return response.value.trim().length > 0;
  }
}

/** Grades one answer automatically (essays are left for a teacher). */
export function gradeResponse(
  question: GradableQuestion,
  response: GradableResponse,
  marks: { marksCents: number; penaltyCents: number },
  extras: AnswerExtras = {},
): AutoGrade {
  if (question.type === "ESSAY") {
    return isAnswered(response, extras)
      ? { status: "PENDING_MANUAL", awardedCents: null }
      : { status: "AUTO", awardedCents: 0 };
  }
  if (!response || !isAnsweredResponse(response)) return { status: "AUTO", awardedCents: 0 };

  const full: AutoGrade = { status: "AUTO", awardedCents: marks.marksCents };
  // `0 - x` rather than `-x`: with negative marking off this must be 0, not -0.
  const wrong: AutoGrade = { status: "AUTO", awardedCents: 0 - marks.penaltyCents };
  // A response of the wrong shape cannot come from a student (saves are validated); it is
  // scored 0 rather than penalised, because it would be a data problem, not a wrong answer.
  const invalid: AutoGrade = { status: "AUTO", awardedCents: 0 };

  switch (question.type) {
    case "SINGLE_CHOICE":
    case "TRUE_FALSE": {
      if (response.kind !== "choice") return invalid;
      const [only, ...rest] = response.optionIds;
      const correct = question.options.find((o) => o.id === only)?.isCorrect === true;
      return correct && rest.length === 0 ? full : wrong;
    }
    case "MULTIPLE_CHOICE": {
      if (response.kind !== "choice") return invalid;
      const selected = new Set(response.optionIds);
      const correctIds = question.options.filter((o) => o.isCorrect).map((o) => o.id);
      const wrongIds = question.options.filter((o) => !o.isCorrect).map((o) => o.id);
      const c = correctIds.filter((id) => selected.has(id)).length;
      const w = wrongIds.filter((id) => selected.has(id)).length;
      const C = correctIds.length;
      const W = wrongIds.length;
      if (C === 0) return invalid;
      const allRight = c === C && w === 0;
      if (allRight) return full;
      if (question.scoringMode === "ALL_OR_NOTHING") return wrong;
      // max(0, c/C − w/W) as one fraction: (c·W − w·C) / (C·W); with no wrong options, c/C.
      const numerator = W === 0 ? c : c * W - w * C;
      const denominator = W === 0 ? C : C * W;
      if (numerator <= 0) return wrong;
      return {
        status: "AUTO",
        awardedCents: divRoundHalfUp(numerator * marks.marksCents, denominator),
      };
    }
    case "SHORT_ANSWER": {
      if (response.kind !== "text") return invalid;
      const given = normalizeAnswerText(response.text, question.caseSensitive);
      const accepted = question.acceptedAnswers.map((a) =>
        normalizeAnswerText(a, question.caseSensitive),
      );
      return accepted.includes(given) ? full : wrong;
    }
    case "NUMERIC": {
      if (response.kind !== "number") return invalid;
      const target = question.numericAnswer === null ? null : parseDecimal(question.numericAnswer);
      const tolerance = parseDecimal(question.tolerance ?? "0");
      if (!target || !tolerance) return invalid;
      const value = parseNumericAnswer(response.value);
      return value && isWithinTolerance(value, target, tolerance) ? full : wrong;
    }
  }
}

/**
 * How an answer counts in summaries, derived only from what is stored, so automatic and
 * manual grades are classified the same way everywhere.
 */
export function outcomeFor(input: {
  answered: boolean;
  gradingStatus: "UNGRADED" | "AUTO" | "PENDING_MANUAL" | "MANUAL";
  awardedCents: number | null;
  marksCents: number;
}): GradeOutcome {
  if (input.gradingStatus === "PENDING_MANUAL" || input.gradingStatus === "UNGRADED") {
    return input.answered ? "PENDING" : "UNANSWERED";
  }
  const awarded = input.awardedCents ?? 0;
  if (!input.answered && awarded === 0) return "UNANSWERED";
  if (awarded >= input.marksCents) return "CORRECT";
  if (awarded > 0) return "PARTIAL";
  return "INCORRECT";
}

export type AttemptSummary = {
  scoreCents: number;
  maxCents: number;
  percentage: number;
  passed: boolean;
  status: "PROVISIONAL" | "FINAL";
  correctCount: number;
  partialCount: number;
  incorrectCount: number;
  unansweredCount: number;
  pendingCount: number;
};

export function summarizeAttempt(
  items: ReadonlyArray<{ marksCents: number; awardedCents: number | null; outcome: GradeOutcome }>,
  passMarksCents: number,
): AttemptSummary {
  const count = (outcome: GradeOutcome) => items.filter((i) => i.outcome === outcome).length;
  const scoreCents = Math.max(0, sumCents(items.map((i) => i.awardedCents ?? 0)));
  const maxCents = sumCents(items.map((i) => i.marksCents));
  const pendingCount = count("PENDING");
  return {
    scoreCents,
    maxCents,
    percentage: percentOf(scoreCents, maxCents),
    passed: scoreCents >= passMarksCents,
    status: pendingCount > 0 ? "PROVISIONAL" : "FINAL",
    correctCount: count("CORRECT"),
    partialCount: count("PARTIAL"),
    incorrectCount: count("INCORRECT"),
    unansweredCount: count("UNANSWERED"),
    pendingCount,
  };
}
