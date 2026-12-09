import { describe, expect, it } from "vitest";
import { questionInputSchema } from "@/lib/validation/question";
import { decimalString, toQuestionRecord, trueFalseAnswerOf } from "./persist";

const base = {
  bankId: "b",
  stem: "Question text",
  difficulty: "MEDIUM",
  marks: "2.5",
  topicIds: [],
};
const parse = (input: object) => questionInputSchema.parse({ ...base, ...input });

describe("toQuestionRecord", () => {
  it("keeps option order as positions for choice questions", () => {
    const { record, options } = toQuestionRecord(
      parse({
        type: "SINGLE_CHOICE",
        options: [
          { text: "A", isCorrect: false },
          { text: "B", isCorrect: true },
        ],
      }),
    );
    expect(record.defaultMarks).toBe("2.5");
    expect(options).toEqual([
      { text: "A", isCorrect: false, position: 0 },
      { text: "B", isCorrect: true, position: 1 },
    ]);
  });

  it("stores the scoring mode only for multiple choice", () => {
    const mc = toQuestionRecord(
      parse({
        type: "MULTIPLE_CHOICE",
        scoringMode: "ALL_OR_NOTHING",
        options: [
          { text: "A", isCorrect: true },
          { text: "B", isCorrect: true },
        ],
      }),
    );
    expect(mc.record.scoringMode).toBe("ALL_OR_NOTHING");
  });

  it("generates the two true/false options", () => {
    const { options } = toQuestionRecord(parse({ type: "TRUE_FALSE", correctAnswer: false }));
    expect(options).toEqual([
      { text: "True", isCorrect: false, position: 0 },
      { text: "False", isCorrect: true, position: 1 },
    ]);
    expect(trueFalseAnswerOf(options.map((o, i) => ({ ...o, id: String(i) })))).toBe(false);
  });

  it("stores short-answer keys and clears unrelated fields", () => {
    const { record, options } = toQuestionRecord(
      parse({ type: "SHORT_ANSWER", acceptedAnswers: ["SELECT"], caseSensitive: true }),
    );
    expect(record).toMatchObject({
      acceptedAnswers: ["SELECT"],
      caseSensitive: true,
      numericAnswer: null,
    });
    expect(options).toEqual([]);
  });

  it("stores numeric answers as exact decimal strings", () => {
    const { record } = toQuestionRecord(
      parse({ type: "NUMERIC", numericAnswer: "0.1", tolerance: "0" }),
    );
    expect([record.numericAnswer, record.tolerance]).toEqual(["0.1", "0"]);
    expect(record.acceptedAnswers).toEqual([]);
  });

  it("maps an empty explanation to null", () => {
    expect(
      toQuestionRecord(parse({ type: "ESSAY", explanation: "" })).record.explanation,
    ).toBeNull();
  });
});

describe("decimalString", () => {
  it.each([
    ["2.50", "2.5"],
    ["10.00", "10"],
    ["0.000100", "0.0001"],
    [null, ""],
  ])("%j → %j", (input, expected) => {
    expect(decimalString(input)).toBe(expected);
  });
});

describe("toQuestionRecord picture", () => {
  it("stores the picture with its description", () => {
    const { record } = toQuestionRecord(
      parse({ type: "ESSAY", imageId: "img1", imageAlt: "Graph of y = x²" }),
    );
    expect([record.imageId, record.imageAlt]).toEqual(["img1", "Graph of y = x²"]);
  });

  it("stores neither when there is no picture (a stray description is dropped)", () => {
    const { record } = toQuestionRecord(parse({ type: "ESSAY", imageAlt: "left over" }));
    expect([record.imageId, record.imageAlt]).toEqual([null, null]);
  });
});
