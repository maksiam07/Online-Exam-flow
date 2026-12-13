import { describe, expect, it } from "vitest";
import type { QuestionSnapshot } from "@/lib/exams/snapshot";
import { toReviewItem, type ReviewAnswerRow } from "./review";

const snapshot: QuestionSnapshot = {
  v: 1,
  questionId: "q1",
  type: "MULTIPLE_CHOICE",
  stem: "Pick the primes",
  explanation: "SECRET-EXPLANATION",
  difficulty: "HARD",
  scoringMode: "PARTIAL",
  options: [
    { id: "o1", text: "2", isCorrect: true },
    { id: "o2", text: "4", isCorrect: false },
    { id: "o3", text: "5", isCorrect: true },
  ],
  acceptedAnswers: ["SECRET-ACCEPTED"],
  caseSensitive: false,
  numericAnswer: "424242",
  tolerance: "0.5",
  topics: ["SECRET-TOPIC"],
  image: { id: "img-1", alt: "Number line from 0 to 6", width: 640, height: 160 },
};

const answer: ReviewAnswerRow = {
  id: "a1",
  position: 2,
  optionOrder: ["o3", "o2", "o1"],
  response: { kind: "choice", optionIds: ["o3", "o2"] },
  gradingStatus: "AUTO",
  awardedMarks: "0",
  feedback: null,
};

describe("toReviewItem", () => {
  it("without the answer key, leaks no correctness, key or explanation", () => {
    const item = toReviewItem(snapshot, answer, "2", { answerKey: false });
    const json = JSON.stringify(item);
    for (const secret of [
      'correct"',
      "isCorrect",
      "SECRET-EXPLANATION",
      "SECRET-ACCEPTED",
      "424242",
      "SECRET-TOPIC",
      "HARD",
      "o1",
      "o3",
    ]) {
      expect(json).not.toContain(secret);
    }
    expect(item.key).toBeUndefined();
  });

  it("lists options in the order this student saw them, marking their choices", () => {
    const item = toReviewItem(snapshot, answer, "2", { answerKey: false });
    expect(item.options).toEqual([
      { text: "5", selected: true },
      { text: "4", selected: true },
      { text: "2", selected: false },
    ]);
  });

  it("with the answer key, adds correctness, accepted answers and the explanation", () => {
    const item = toReviewItem(snapshot, answer, "2", { answerKey: true });
    expect(item.options.map((o) => o.correct)).toEqual([true, false, true]);
    expect(item.key).toEqual({
      acceptedAnswers: ["SECRET-ACCEPTED"],
      numericAnswer: "424242",
      tolerance: "0.5",
      explanation: "SECRET-EXPLANATION",
    });
  });

  it("derives the outcome from the stored grade", () => {
    expect(toReviewItem(snapshot, answer, "2", { answerKey: false }).outcome).toBe("INCORRECT");
    expect(
      toReviewItem(snapshot, { ...answer, awardedMarks: "1" }, "2", { answerKey: false }).outcome,
    ).toBe("PARTIAL");
    expect(
      toReviewItem(snapshot, { ...answer, response: null, awardedMarks: "0" }, "2", {
        answerKey: false,
      }).outcome,
    ).toBe("UNANSWERED");
  });

  it("shows typed answers and pending essays", () => {
    const essay: QuestionSnapshot = { ...snapshot, type: "ESSAY", options: [] };
    const item = toReviewItem(
      essay,
      {
        ...answer,
        optionOrder: [],
        response: { kind: "text", text: "My essay" },
        gradingStatus: "PENDING_MANUAL",
        awardedMarks: null,
      },
      "5",
      { answerKey: false },
    );
    expect(item).toMatchObject({ responseText: "My essay", awarded: null, outcome: "PENDING" });
  });

  it("shows photos of a handwritten answer, which count as answered", () => {
    const essay: QuestionSnapshot = { ...snapshot, type: "ESSAY", options: [] };
    const item = toReviewItem(
      essay,
      {
        ...answer,
        optionOrder: [],
        response: null,
        gradingStatus: "PENDING_MANUAL",
        awardedMarks: null,
        photos: [{ id: "p1", width: 800, height: 1000 }],
      },
      "5",
      { answerKey: false },
    );
    expect(item.outcome).toBe("PENDING");
    expect(item.photos).toEqual([
      { id: "p1", src: "/api/answer-photos/p1", width: 800, height: 1000 },
    ]);
    expect(toReviewItem(snapshot, answer, "2", { answerKey: false }).photos).toEqual([]);
  });
});
