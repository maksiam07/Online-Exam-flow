import { describe, expect, it } from "vitest";
import {
  gradeResponse,
  isAnswered,
  outcomeFor,
  penaltyCents,
  summarizeAttempt,
  type GradableQuestion,
  type GradableResponse,
  type GradeOutcome,
} from "./grading";

const base: GradableQuestion = {
  type: "SINGLE_CHOICE",
  scoringMode: "ALL_OR_NOTHING",
  options: [],
  acceptedAnswers: [],
  caseSensitive: false,
  numericAnswer: null,
  tolerance: null,
};

const choice = (...optionIds: string[]): GradableResponse => ({ kind: "choice", optionIds });
const text = (value: string): GradableResponse => ({ kind: "text", text: value });
const num = (value: string): GradableResponse => ({ kind: "number", value });

/** 1 mark, 25% negative marking unless stated. */
const ONE = { marksCents: 100, penaltyCents: 25 };
const award = (q: GradableQuestion, r: GradableResponse, m = ONE) =>
  gradeResponse(q, r, m).awardedCents;

describe("penaltyCents", () => {
  it("takes a percentage of the marks, rounding half up to the cent", () => {
    expect(penaltyCents(100, 2500)).toBe(25);
    expect(penaltyCents(200, 5000)).toBe(100);
    expect(penaltyCents(150, 3333)).toBe(50); // 49.995 → 50
    expect(penaltyCents(100, 3333)).toBe(33); // 33.33 → 33
    expect(penaltyCents(100, 10_000)).toBe(100);
  });

  it("is zero when negative marking is off", () => {
    expect(penaltyCents(500, 0)).toBe(0);
  });
});

describe("blank answers", () => {
  const q: GradableQuestion = { ...base, options: [{ id: "a", isCorrect: true }] };
  it.each([null, choice(), text("   "), num(" ")])("%j scores 0 with no penalty", (r) => {
    expect(gradeResponse(q, r, ONE)).toEqual({ status: "AUTO", awardedCents: 0 });
  });

  it("a blank essay is not sent for manual grading", () => {
    expect(gradeResponse({ ...base, type: "ESSAY" }, text(""), ONE)).toEqual({
      status: "AUTO",
      awardedCents: 0,
    });
  });
});

describe("single choice and true/false", () => {
  const q: GradableQuestion = {
    ...base,
    options: [
      { id: "a", isCorrect: false },
      { id: "b", isCorrect: true },
      { id: "c", isCorrect: false },
    ],
  };

  it("awards full marks for the correct option", () => {
    expect(award(q, choice("b"))).toBe(100);
    expect(award({ ...q, type: "TRUE_FALSE" }, choice("b"))).toBe(100);
  });

  it("applies the penalty to a wrong option", () => {
    expect(award(q, choice("a"))).toBe(-25);
    expect(award(q, choice("a"), { marksCents: 100, penaltyCents: 0 })).toBe(0);
  });

  it("treats several selections as wrong, even if one is correct", () => {
    expect(award(q, choice("b", "c"))).toBe(-25);
  });

  it("treats an option of another question as wrong", () => {
    expect(award(q, choice("zzz"))).toBe(-25);
  });
});

describe("multiple choice", () => {
  // Two correct (a, b), two wrong (c, d).
  const options = [
    { id: "a", isCorrect: true },
    { id: "b", isCorrect: true },
    { id: "c", isCorrect: false },
    { id: "d", isCorrect: false },
  ];
  const strict: GradableQuestion = { ...base, type: "MULTIPLE_CHOICE", options };
  const partial: GradableQuestion = { ...strict, scoringMode: "PARTIAL" };
  const TWO = { marksCents: 200, penaltyCents: 50 };

  it("all-or-nothing needs exactly the correct set", () => {
    expect(award(strict, choice("b", "a"), TWO)).toBe(200);
    expect(award(strict, choice("a"), TWO)).toBe(-50);
    expect(award(strict, choice("a", "b", "c"), TWO)).toBe(-50);
  });

  it.each([
    [["a", "b"], 200], // 2/2 − 0/2 = 1
    [["a"], 100], // 1/2 − 0 = 0.5
    [["a", "b", "c"], 100], // 1 − 1/2 = 0.5
    [["a", "c"], -50], // 1/2 − 1/2 = 0 → counts as wrong
    [["a", "b", "c", "d"], -50], // 1 − 1 = 0 → wrong
    [["c"], -50], // 0 − 1/2 < 0 → wrong
  ])("partial: %j → %i cents", (selected, cents) => {
    expect(award(partial, choice(...selected), TWO)).toBe(cents);
  });

  it("partial credit rounds half up to the cent", () => {
    const three: GradableQuestion = {
      ...partial,
      options: [
        { id: "a", isCorrect: true },
        { id: "b", isCorrect: true },
        { id: "c", isCorrect: true },
        { id: "d", isCorrect: false },
      ],
    };
    expect(award(three, choice("a"))).toBe(33); // 1/3 of 1 mark
    expect(award(three, choice("a", "b"))).toBe(67); // 2/3 of 1 mark = 66.67
  });

  it("partial credit works when every option is correct (no wrong options)", () => {
    const allCorrect: GradableQuestion = {
      ...partial,
      options: [
        { id: "a", isCorrect: true },
        { id: "b", isCorrect: true },
        { id: "c", isCorrect: true },
      ],
    };
    expect(award(allCorrect, choice("a", "b"))).toBe(67);
    expect(award(allCorrect, choice("a", "b", "c"))).toBe(100);
  });

  it("never awards more than the question's marks", () => {
    for (const selected of [["a"], ["a", "b"], ["a", "b", "c"], ["b", "d"]]) {
      expect(award(partial, choice(...selected), TWO)).toBeLessThanOrEqual(200);
    }
  });
});

describe("short answer", () => {
  const q: GradableQuestion = {
    ...base,
    type: "SHORT_ANSWER",
    acceptedAnswers: ["DISTINCT", "select distinct"],
  };

  it("ignores case, surrounding and repeated whitespace", () => {
    expect(award(q, text("distinct"))).toBe(100);
    expect(award(q, text("  Select   DISTINCT "))).toBe(100);
  });

  it("folds compatibility characters (NFKC)", () => {
    expect(award(q, text("ＤＩＳＴＩＮＣＴ"))).toBe(100); // full-width letters
  });

  it("respects case-sensitive questions", () => {
    const sensitive = { ...q, caseSensitive: true };
    expect(award(sensitive, text("DISTINCT"))).toBe(100);
    expect(award(sensitive, text("distinct"))).toBe(-25);
  });

  it("penalises answers not in the accepted list", () => {
    expect(award(q, text("unique"))).toBe(-25);
  });
});

describe("numeric", () => {
  const q: GradableQuestion = { ...base, type: "NUMERIC", numericAnswer: "20", tolerance: null };

  it("needs the exact value when there is no tolerance", () => {
    expect(award(q, num("20"))).toBe(100);
    expect(award(q, num("20.000"))).toBe(100);
    expect(award(q, num("2e1"))).toBe(100);
    expect(award(q, num("20.001"))).toBe(-25);
  });

  it("accepts anything within the tolerance, boundaries included", () => {
    const tolerant = { ...q, numericAnswer: "3.14", tolerance: "0.01" };
    expect(award(tolerant, num("3.13"))).toBe(100);
    expect(award(tolerant, num("3.15"))).toBe(100);
    expect(award(tolerant, num("3,14159"))).toBe(100); // decimal comma
    expect(award(tolerant, num("3.151"))).toBe(-25);
  });

  it("penalises text that is not a number", () => {
    expect(award(q, num("1,2,"))).toBe(-25);
    expect(award(q, num("--"))).toBe(-25);
  });
});

describe("essays and malformed data", () => {
  it("sends answered essays for manual grading", () => {
    expect(gradeResponse({ ...base, type: "ESSAY" }, text("My essay"), ONE)).toEqual({
      status: "PENDING_MANUAL",
      awardedCents: null,
    });
  });

  it("counts photos of a handwritten answer as an answer, even with nothing typed", () => {
    const essay: GradableQuestion = { ...base, type: "ESSAY" };
    expect(gradeResponse(essay, null, ONE, { photoCount: 2 })).toEqual({
      status: "PENDING_MANUAL",
      awardedCents: null,
    });
    expect(gradeResponse(essay, text(" "), ONE, { photoCount: 0 })).toEqual({
      status: "AUTO",
      awardedCents: 0,
    });
    expect(isAnswered(null, { photoCount: 1 })).toBe(true);
    expect(isAnswered(text(""))).toBe(false);
  });

  it("ignores photos on automatically graded questions", () => {
    const q: GradableQuestion = { ...base, options: [{ id: "a", isCorrect: true }] };
    expect(gradeResponse(q, null, ONE, { photoCount: 3 })).toEqual({
      status: "AUTO",
      awardedCents: 0,
    });
  });

  it("scores a response of the wrong shape 0, without a penalty", () => {
    const q: GradableQuestion = { ...base, options: [{ id: "a", isCorrect: true }] };
    expect(award(q, text("a"))).toBe(0);
    expect(award({ ...q, type: "SHORT_ANSWER" }, choice("a"))).toBe(0);
    expect(award({ ...q, type: "NUMERIC", numericAnswer: "1" }, text("1"))).toBe(0);
  });
});

describe("outcomeFor", () => {
  const m = { marksCents: 200 };
  it.each([
    [{ answered: false, gradingStatus: "AUTO", awardedCents: 0 }, "UNANSWERED"],
    [{ answered: true, gradingStatus: "AUTO", awardedCents: 200 }, "CORRECT"],
    [{ answered: true, gradingStatus: "AUTO", awardedCents: 50 }, "PARTIAL"],
    [{ answered: true, gradingStatus: "AUTO", awardedCents: 0 }, "INCORRECT"],
    [{ answered: true, gradingStatus: "AUTO", awardedCents: -50 }, "INCORRECT"],
    [{ answered: true, gradingStatus: "PENDING_MANUAL", awardedCents: null }, "PENDING"],
    [{ answered: true, gradingStatus: "MANUAL", awardedCents: 150 }, "PARTIAL"],
    [{ answered: true, gradingStatus: "MANUAL", awardedCents: 200 }, "CORRECT"],
    [{ answered: false, gradingStatus: "UNGRADED", awardedCents: null }, "UNANSWERED"],
  ] as const)("%j → %s", (input, outcome) => {
    expect(outcomeFor({ ...input, ...m })).toBe(outcome);
  });
});

describe("summarizeAttempt", () => {
  const item = (marksCents: number, awardedCents: number | null, outcome: GradeOutcome) => ({
    marksCents,
    awardedCents,
    outcome,
  });

  it("adds up marks exactly and counts outcomes", () => {
    const summary = summarizeAttempt(
      [
        item(100, 100, "CORRECT"),
        item(150, 75, "PARTIAL"),
        item(100, -25, "INCORRECT"),
        item(110, 0, "UNANSWERED"),
      ],
      250,
    );
    expect(summary).toEqual({
      scoreCents: 150,
      maxCents: 460,
      percentage: 32.61,
      passed: false,
      status: "FINAL",
      correctCount: 1,
      partialCount: 1,
      incorrectCount: 1,
      unansweredCount: 1,
      pendingCount: 0,
    });
  });

  it("floors the total at zero", () => {
    const summary = summarizeAttempt([item(100, -25, "INCORRECT"), item(100, -25, "INCORRECT")], 0);
    expect(summary.scoreCents).toBe(0);
    expect(summary.percentage).toBe(0);
  });

  it("is provisional while an essay waits, counting the essay as 0 for now", () => {
    const summary = summarizeAttempt([item(100, 100, "CORRECT"), item(500, null, "PENDING")], 100);
    expect(summary.status).toBe("PROVISIONAL");
    expect(summary.scoreCents).toBe(100);
    expect(summary.maxCents).toBe(600);
    expect(summary.pendingCount).toBe(1);
  });

  it("passes at exactly the pass mark", () => {
    expect(summarizeAttempt([item(500, 250, "PARTIAL")], 250).passed).toBe(true);
    expect(summarizeAttempt([item(500, 249, "PARTIAL")], 250).passed).toBe(false);
  });

  it("handles an empty attempt", () => {
    expect(summarizeAttempt([], 0)).toMatchObject({ scoreCents: 0, maxCents: 0, percentage: 0 });
  });
});
