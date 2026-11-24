import { describe, expect, it } from "vitest";
import { questionInputSchema } from "@/lib/validation/question";
import { toQuestionRecord, type StoredQuestion } from "../persist";
import { normalizeHeader, type SheetRow } from "./columns";
import { neutralizeFormula, restoreNeutralized } from "./csv-safety";
import {
  joinList,
  parseCorrectIndexes,
  parseSheetRow,
  parseType,
  questionToSheetRow,
  splitList,
} from "./rows";

function expectOk(row: SheetRow) {
  const result = parseSheetRow(row);
  if (!result.ok) throw new Error(`Expected a valid row, got ${JSON.stringify(result.errors)}`);
  return result;
}

function errorsOf(row: SheetRow) {
  const result = parseSheetRow(row);
  return result.ok ? [] : result.errors;
}

describe("normalizeHeader", () => {
  it.each([
    ["type", "type"],
    [" Question ", "stem"],
    ["Option A", "option_1"],
    ["option-3", "option_3"],
    ["OPTION_8", "option_8"],
    ["option 9", null],
    ["Correct Answer", "correct"],
    ["Points", "marks"],
    ["﻿type", "type"],
    ["tags", "topics"],
    ["favourite colour", null],
  ])("%j → %j", (raw, expected) => {
    expect(normalizeHeader(raw)).toBe(expected);
  });
});

describe("list and value parsing", () => {
  it("splits on pipes and honours \\| escapes", () => {
    expect(splitList("a | b\\|c |  | d")).toEqual(["a", "b|c", "d"]);
    expect(splitList(joinList(["x|y", "z"]))).toEqual(["x|y", "z"]);
  });

  it.each([
    ["Single", "SINGLE_CHOICE"],
    ["multiple choice", "MULTIPLE_CHOICE"],
    ["True/False", "TRUE_FALSE"],
    ["TF", "TRUE_FALSE"],
    ["short answer", "SHORT_ANSWER"],
    ["Numeric", "NUMERIC"],
    ["essay", "ESSAY"],
    ["matching", null],
  ])("type %j → %j", (raw, expected) => {
    expect(parseType(raw)).toBe(expected);
  });

  it.each([
    ["B", [1]],
    ["a, c", [0, 2]],
    ["1;3", [0, 2]],
    ["2 4 2", [1, 3]],
    ["", []],
    ["Z", null],
    ["9", null],
  ])("correct %j → %j", (raw, expected) => {
    expect(parseCorrectIndexes(raw)).toEqual(expected);
  });
});

describe("parseSheetRow — valid rows", () => {
  it("single choice with letter key, defaults for difficulty and marks", () => {
    const { question, topicNames } = expectOk({
      type: "single",
      stem: "Which clause filters groups?",
      option_1: "WHERE",
      option_2: "HAVING",
      option_3: "ORDER BY",
      correct: "B",
      topics: "SQL | Aggregation",
    });
    expect(question).toMatchObject({ type: "SINGLE_CHOICE", difficulty: "MEDIUM", marks: 1 });
    expect(question.type === "SINGLE_CHOICE" && question.options.map((o) => o.isCorrect)).toEqual([
      false,
      true,
      false,
    ]);
    expect(topicNames).toEqual(["SQL", "Aggregation"]);
  });

  it("skips empty option columns but keeps `correct` aligned to column numbers", () => {
    const { question } = expectOk({
      type: "multiple",
      stem: "Pick primes",
      option_1: "2",
      option_3: "4",
      option_4: "5",
      correct: "1,4",
    });
    expect(question.type === "MULTIPLE_CHOICE" && question.options).toEqual([
      { text: "2", isCorrect: true },
      { text: "4", isCorrect: false },
      { text: "5", isCorrect: true },
    ]);
  });

  it("true/false from words", () => {
    const { question } = expectOk({ type: "tf", stem: "SQL is declarative.", correct: "yes" });
    expect(question.type === "TRUE_FALSE" && question.correctAnswer).toBe(true);
  });

  it("short answer from accepted_answers, or from correct as a fallback", () => {
    const a = expectOk({
      type: "short",
      stem: "Key that uniquely identifies a row?",
      accepted_answers: "primary key | PK",
      case_sensitive: "no",
    });
    expect(a.question.type === "SHORT_ANSWER" && a.question.acceptedAnswers).toEqual([
      "primary key",
      "PK",
    ]);
    const b = expectOk({ type: "short", stem: "Capital of France?", correct: "Paris" });
    expect(b.question.type === "SHORT_ANSWER" && b.question.acceptedAnswers).toEqual(["Paris"]);
  });

  it("numeric with tolerance; negative answers survive formula neutralisation", () => {
    const { question } = expectOk({
      type: "numeric",
      stem: "Freezing point in °F?",
      numeric_answer: "32",
      tolerance: "0.5",
    });
    expect(question.type === "NUMERIC" && [question.numericAnswer, question.tolerance]).toEqual([
      32, 0.5,
    ]);
    const neg = expectOk({ type: "numeric", stem: "−40 °C in °F?", numeric_answer: "-40" });
    expect(neg.question.type === "NUMERIC" && neg.question.numericAnswer).toBe(-40);
  });

  it("essay needs only type and stem", () => {
    expectOk({
      type: "essay",
      stem: "Discuss normalisation trade-offs.",
      marks: "10",
      difficulty: "hard",
    });
  });
});

describe("parseSheetRow — errors point at the column to fix", () => {
  it("unknown or missing type", () => {
    expect(errorsOf({ type: "matching", stem: "x?" })[0]?.column).toBe("type");
    expect(errorsOf({ stem: "x?" })[0]?.message).toBe("Type is required");
  });

  it("missing stem", () => {
    expect(errorsOf({ type: "essay", stem: "" })).toEqual([
      { column: "stem", message: expect.stringMatching(/at least 3/) },
    ]);
  });

  it("single choice with two correct options", () => {
    const errors = errorsOf({
      type: "single",
      stem: "Pick one",
      option_1: "a",
      option_2: "b",
      correct: "A,B",
    });
    expect(errors).toEqual([{ column: "correct", message: "Mark exactly one option as correct" }]);
  });

  it("correct pointing at an empty option column", () => {
    const errors = errorsOf({
      type: "single",
      stem: "Pick one",
      option_1: "a",
      option_2: "b",
      correct: "C",
    });
    expect(errors[0]).toEqual({
      column: "correct",
      message: "Option 3 is marked correct but option_3 is empty",
    });
  });

  it("duplicate option texts are reported on the right option column", () => {
    const errors = errorsOf({
      type: "single",
      stem: "Pick",
      option_1: "Yes",
      option_3: "yes",
      correct: "A",
    });
    expect(errors).toEqual([{ column: "option_3", message: "Same text as option 1" }]);
  });

  it("comma decimals are rejected rather than misread", () => {
    expect(errorsOf({ type: "numeric", stem: "Pi?", numeric_answer: "3,14" })[0]?.column).toBe(
      "numeric_answer",
    );
    expect(errorsOf({ type: "essay", stem: "Essay?", marks: "2,5" })[0]?.column).toBe("marks");
  });

  it("bad difficulty, scoring mode and booleans", () => {
    expect(errorsOf({ type: "essay", stem: "Essay?", difficulty: "brutal" })[0]?.column).toBe(
      "difficulty",
    );
    expect(
      errorsOf({
        type: "multiple",
        stem: "Pick",
        option_1: "a",
        option_2: "b",
        correct: "A",
        scoring_mode: "half",
      })[0]?.column,
    ).toBe("scoring_mode");
    expect(errorsOf({ type: "tf", stem: "Statement", correct: "maybe" })[0]?.column).toBe(
      "correct",
    );
  });

  it("collects several problems in one row", () => {
    const errors = errorsOf({ type: "numeric", stem: "", numeric_answer: "abc", marks: "-1" });
    expect(errors.map((e) => e.column).sort()).toEqual(["marks", "numeric_answer", "stem"]);
  });
});

describe("CSV formula-injection safety", () => {
  it.each([
    ['=HYPERLINK("http://evil")', '\'=HYPERLINK("http://evil")'],
    ["+1+1", "'+1+1"],
    ["@SUM(A1)", "'@SUM(A1)"],
    ["-2+3", "'-2+3"],
    ["-40", "-40"],
    ["3.5", "3.5"],
    ["Normal text", "Normal text"],
  ])("%j → %j", (raw, expected) => {
    expect(neutralizeFormula(raw)).toBe(expected);
    expect(restoreNeutralized(neutralizeFormula(raw))).toBe(raw);
  });

  it("does not strip a legitimate leading apostrophe", () => {
    expect(restoreNeutralized("'tis the season")).toBe("'tis the season");
  });
});

describe("export → import round trip", () => {
  const roundTrip = (input: Record<string, unknown>, topics: string[] = []) => {
    const parsed = questionInputSchema.parse({
      bankId: "b",
      topicIds: [],
      difficulty: "HARD",
      marks: "2.5",
      ...input,
    });
    const { record, options } = toQuestionRecord(parsed);
    const stored: StoredQuestion & { topics: string[] } = {
      ...record,
      defaultMarks: record.defaultMarks,
      options: options.map((o, i) => ({ ...o, id: `o${i}` })),
      topics,
    };
    const row = questionToSheetRow(stored);
    const back = expectOk(row);
    const { bankId: _b, topicIds: _t, ...expected } = parsed;
    expect(back.question).toEqual(expected);
    expect(back.topicNames).toEqual(topics);
  };

  it("single choice", () =>
    roundTrip(
      {
        type: "SINGLE_CHOICE",
        stem: "Which one?",
        explanation: "Because.",
        options: [
          { text: "a | pipe", isCorrect: false },
          { text: "b", isCorrect: true },
        ],
      },
      ["SQL", "Joins"],
    ));

  it("multiple choice (all or nothing)", () =>
    roundTrip({
      type: "MULTIPLE_CHOICE",
      stem: "Pick",
      scoringMode: "ALL_OR_NOTHING",
      options: [
        { text: "x", isCorrect: true },
        { text: "y", isCorrect: false },
        { text: "z", isCorrect: true },
      ],
    }));

  it("true / false", () =>
    roundTrip({ type: "TRUE_FALSE", stem: "Statement", correctAnswer: false }));
  it("short answer", () =>
    roundTrip({
      type: "SHORT_ANSWER",
      stem: "Formula of salt?",
      acceptedAnswers: ["NaCl"],
      caseSensitive: true,
    }));
  it("numeric", () =>
    roundTrip({ type: "NUMERIC", stem: "Value?", numericAnswer: -0.125, tolerance: 0.001 }));
  it("essay", () => roundTrip({ type: "ESSAY", stem: "Discuss." }));
});
