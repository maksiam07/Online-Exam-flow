import { describe, expect, it } from "vitest";
import type { QuestionSnapshot } from "./snapshot";
import { toStudentQuestion } from "./student-view";

const snapshot: QuestionSnapshot = {
  v: 1,
  questionId: "q1",
  type: "MULTIPLE_CHOICE",
  stem: "Pick the primes",
  explanation: "SECRET-EXPLANATION",
  difficulty: "HARD",
  scoringMode: "PARTIAL",
  options: [
    { id: "opt-real-1", text: "2", isCorrect: true },
    { id: "opt-real-2", text: "4", isCorrect: false },
    { id: "opt-real-3", text: "5", isCorrect: true },
  ],
  acceptedAnswers: ["SECRET-ACCEPTED"],
  caseSensitive: false,
  numericAnswer: "424242",
  tolerance: "0.5",
  topics: ["SECRET-TOPIC"],
};

const answer = {
  id: "ans1",
  position: 3,
  optionOrder: ["opt-real-3", "opt-real-1", "opt-real-2"],
  response: { kind: "choice", optionIds: ["opt-real-3"] },
  flagged: true,
  revision: 7,
  timeSpentMs: 1234,
};

describe("toStudentQuestion (answer-key leak protection)", () => {
  it("contains exactly the allow-listed fields", () => {
    expect(Object.keys(toStudentQuestion(snapshot, answer, "2")).sort()).toEqual(
      [
        "answerId",
        "flagged",
        "marks",
        "options",
        "position",
        "response",
        "revision",
        "stem",
        "timeSpentMs",
        "type",
      ].sort(),
    );
  });

  it("never includes correctness, accepted answers, numeric keys, explanations, topics or real option ids", () => {
    const json = JSON.stringify(toStudentQuestion(snapshot, answer, "2"));
    for (const secret of [
      "isCorrect",
      "SECRET-EXPLANATION",
      "SECRET-ACCEPTED",
      "424242",
      "tolerance",
      "SECRET-TOPIC",
      "HARD",
      "opt-real",
    ]) {
      expect(json).not.toContain(secret);
    }
  });

  it("lists options in this attempt's shuffled order under opaque keys", () => {
    expect(toStudentQuestion(snapshot, answer, "2").options).toEqual([
      { id: "k0", text: "5" },
      { id: "k1", text: "2" },
      { id: "k2", text: "4" },
    ]);
  });

  it("returns the saved response in keys, and falls back to authoring order", () => {
    expect(toStudentQuestion(snapshot, answer, "2").response).toEqual({
      kind: "choice",
      optionIds: ["k0"],
    });
    const q = toStudentQuestion(snapshot, { ...answer, optionOrder: [] }, "2");
    expect(q.options.map((o) => o.text)).toEqual(["2", "4", "5"]);
    expect(q.response).toEqual({ kind: "choice", optionIds: ["k2"] });
  });
});
