import { describe, expect, it } from "vitest";
import { buildQuestionSnapshot, parseQuestionSnapshot } from "./snapshot";

const question = {
  id: "q1",
  type: "MULTIPLE_CHOICE" as const,
  stem: "Pick primes",
  explanation: null,
  difficulty: "EASY" as const,
  scoringMode: "PARTIAL" as const,
  acceptedAnswers: [],
  caseSensitive: false,
  numericAnswer: null,
  tolerance: null,
  options: [
    { id: "o2", text: "3", isCorrect: true, position: 1 },
    { id: "o1", text: "2", isCorrect: true, position: 0 },
    { id: "o3", text: "4", isCorrect: false, position: 2 },
  ],
  topics: ["Primes", "Arithmetic"],
};

describe("question snapshots", () => {
  it("orders options by position and keeps the answer key", () => {
    const snap = buildQuestionSnapshot(question);
    expect(snap.options).toEqual([
      { id: "o1", text: "2", isCorrect: true },
      { id: "o2", text: "3", isCorrect: true },
      { id: "o3", text: "4", isCorrect: false },
    ]);
    expect(snap.topics).toEqual(["Arithmetic", "Primes"]);
  });

  it("stores decimals as normalised strings", () => {
    const snap = buildQuestionSnapshot({
      ...question,
      type: "NUMERIC",
      options: [],
      numericAnswer: { toString: () => "3.140000" },
      tolerance: { toString: () => "0.010000" },
    });
    expect([snap.numericAnswer, snap.tolerance]).toEqual(["3.14", "0.01"]);
  });

  it("survives a JSON round trip (it is stored as jsonb)", () => {
    const snap = buildQuestionSnapshot(question);
    expect(parseQuestionSnapshot(JSON.parse(JSON.stringify(snap)))).toEqual(snap);
  });

  it("freezes the picture with its description, or none", () => {
    expect(buildQuestionSnapshot(question).image).toBeNull();
    const snap = buildQuestionSnapshot({
      ...question,
      image: { id: "img1", width: 800, height: 450 },
      imageAlt: "Venn diagram of A and B",
    });
    expect(snap.image).toEqual({
      id: "img1",
      alt: "Venn diagram of A and B",
      width: 800,
      height: 450,
    });
    expect(parseQuestionSnapshot(JSON.parse(JSON.stringify(snap)))).toEqual(snap);
  });

  it("reads snapshots published before pictures existed", () => {
    const { image: _image, ...legacy } = buildQuestionSnapshot(question);
    expect(parseQuestionSnapshot(legacy).image).toBeNull();
  });

  it("rejects malformed or future-version snapshots", () => {
    expect(() => parseQuestionSnapshot({ ...buildQuestionSnapshot(question), v: 2 })).toThrow();
    expect(() => parseQuestionSnapshot({ v: 1 })).toThrow();
  });
});
