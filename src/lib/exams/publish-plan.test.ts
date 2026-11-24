import { describe, expect, it } from "vitest";
import { matchesRule, planExam, type CandidateQuestion, type RuleSpec } from "./publish-plan";

const q = (id: string, over: Partial<CandidateQuestion> = {}): CandidateQuestion => ({
  id,
  bankId: "b1",
  type: "SINGLE_CHOICE",
  difficulty: "MEDIUM",
  topicIds: ["sql"],
  archived: false,
  ...over,
});

const rule = (id: string, over: Partial<RuleSpec> = {}): RuleSpec => ({
  id,
  position: 0,
  count: 1,
  marksEachCents: 100,
  bankId: null,
  topicId: null,
  difficulty: null,
  type: null,
  ...over,
});

describe("matchesRule", () => {
  it("treats null filters as 'any' and applies the rest together", () => {
    const hardSql = rule("r", { topicId: "sql", difficulty: "HARD" });
    expect(matchesRule(q("1", { difficulty: "HARD" }), hardSql)).toBe(true);
    expect(matchesRule(q("2", { difficulty: "EASY" }), hardSql)).toBe(false);
    expect(matchesRule(q("3", { difficulty: "HARD", topicIds: ["joins"] }), hardSql)).toBe(false);
    expect(matchesRule(q("4", { bankId: "b2" }), rule("r", { bankId: "b1" }))).toBe(false);
    expect(matchesRule(q("5", { type: "ESSAY" }), rule("r", { type: "ESSAY" }))).toBe(true);
  });

  it("never matches archived questions", () => {
    expect(matchesRule(q("1", { archived: true }), rule("r"))).toBe(false);
  });
});

describe("planExam", () => {
  it("requires at least one question or rule", () => {
    expect(planExam([], [], [], 0).problems).toEqual(["Add at least one question or random rule."]);
  });

  it("totals fixed and random marks exactly", () => {
    const plan = planExam(
      [
        { questionId: "f1", position: 0, marksCents: 150, archived: false },
        { questionId: "f2", position: 1, marksCents: 25, archived: false },
      ],
      [rule("r1", { count: 2, marksEachCents: 110 })],
      [q("a"), q("b"), q("c")],
      0,
    );
    expect(plan.problems).toEqual([]);
    expect(plan.totalMarksCents).toBe(150 + 25 + 220);
    expect(plan.questionsPerAttempt).toBe(4);
    expect(plan.pools.r1).toEqual(["a", "b", "c"]);
  });

  it("never draws a fixed question at random", () => {
    const plan = planExam(
      [{ questionId: "a", position: 0, marksCents: 100, archived: false }],
      [rule("r1")],
      [q("a"), q("b")],
      0,
    );
    expect(plan.pools.r1).toEqual(["b"]);
  });

  it("reports a rule whose pool is too small", () => {
    const plan = planExam(
      [],
      [rule("r1", { count: 5, difficulty: "HARD" })],
      [q("a", { difficulty: "HARD" }), q("b")],
      0,
    );
    expect(plan.problems).toEqual(["Random rule 1 needs 5 questions but its pool has only 1."]);
    expect(plan.ruleStats).toEqual([{ ruleId: "r1", matching: 1, poolSize: 1, required: 5 }]);
  });

  it("keeps pools disjoint, letting the most specific rule claim its questions first", () => {
    // Rule 1 (broad): 3 SQL questions. Rule 2 (specific): 2 hard SQL questions.
    const candidates = [
      q("h1", { difficulty: "HARD" }),
      q("h2", { difficulty: "HARD" }),
      q("m1"),
      q("m2"),
      q("m3"),
    ];
    const plan = planExam(
      [],
      [
        rule("broad", { position: 0, count: 3, topicId: "sql" }),
        rule("hard", { position: 1, count: 2, topicId: "sql", difficulty: "HARD" }),
      ],
      candidates,
      0,
    );
    expect(plan.pools.hard).toEqual(["h1", "h2"]);
    expect(plan.pools.broad).toEqual(["m1", "m2", "m3"]);
    expect(plan.problems).toEqual([]);
  });

  it("explains when other rules used up the matching questions", () => {
    const plan = planExam(
      [],
      [rule("a", { position: 0, count: 2 }), rule("b", { position: 1, count: 2 })],
      [q("1"), q("2"), q("3")],
      0,
    );
    expect(plan.problems).toEqual([
      "Random rule 2 needs 2 questions but its pool has only 0 (3 matching questions are used by other rules or the fixed list).",
    ]);
  });

  it("flags archived fixed questions and an impossible pass mark", () => {
    const plan = planExam(
      [{ questionId: "f", position: 0, marksCents: 200, archived: true }],
      [],
      [],
      500,
    );
    expect(plan.problems).toEqual([
      "Question 1 in the fixed list has been archived. Remove it or restore it in the bank.",
      "The pass mark (5) is higher than the total marks (2).",
    ]);
  });
});
