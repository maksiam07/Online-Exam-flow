import { describe, expect, it } from "vitest";
import {
  analyseItem,
  bestAttempts,
  describeScores,
  difficultyBand,
  discriminationBand,
  extremeGroups,
  itemScore,
  median,
  MIN_STUDENTS,
  optionCounts,
  scoreDistribution,
  topicPerformance,
  type ItemObservation,
} from "./analytics";

function obs(studentId: string, awarded: number | null, extra: Partial<ItemObservation> = {}) {
  return {
    studentId,
    awardedCents: awarded,
    marksCents: 100,
    answered: true,
    timeSpentMs: 0,
    ...extra,
  } satisfies ItemObservation;
}

describe("median", () => {
  it("handles odd, even and empty lists", () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 3, 2])).toBe(2.5);
    expect(median([])).toBeNull();
  });
});

describe("describeScores", () => {
  it("returns null without data", () => {
    expect(describeScores([])).toBeNull();
  });

  it("computes mean, median, population standard deviation and range", () => {
    expect(describeScores([2, 4, 4, 4, 5, 5, 7, 9])).toEqual({
      count: 8,
      mean: 5,
      median: 4.5,
      stdDev: 2,
      min: 2,
      max: 9,
    });
  });

  it("rounds to two decimals", () => {
    expect(describeScores([10, 20, 20])!.mean).toBe(16.67);
  });
});

describe("scoreDistribution", () => {
  it("creates ten buckets and puts 100 in the last one", () => {
    const buckets = scoreDistribution([0, 9.99, 10, 55, 99.5, 100]);
    expect(buckets).toHaveLength(10);
    expect(buckets[0]).toMatchObject({ label: "0–10", count: 2 });
    expect(buckets[1]!.count).toBe(1);
    expect(buckets[5]!.count).toBe(1);
    expect(buckets[9]).toMatchObject({ label: "90–100", count: 2 });
    expect(buckets.reduce((n, b) => n + b.count, 0)).toBe(6);
  });

  it("clamps out-of-range values", () => {
    const buckets = scoreDistribution([-5, 120]);
    expect(buckets[0]!.count).toBe(1);
    expect(buckets[9]!.count).toBe(1);
  });
});

describe("itemScore", () => {
  it("is a proportion clamped to 0..1", () => {
    expect(itemScore({ awardedCents: 50, marksCents: 200 })).toBe(0.25);
    expect(itemScore({ awardedCents: -25, marksCents: 100 })).toBe(0);
    expect(itemScore({ awardedCents: 300, marksCents: 100 })).toBe(1);
    expect(itemScore({ awardedCents: 0, marksCents: 0 })).toBe(0);
  });
});

describe("bands", () => {
  it("labels difficulty", () => {
    expect(difficultyBand(0.85)).toBe("EASY");
    expect(difficultyBand(0.8)).toBe("EASY");
    expect(difficultyBand(0.5)).toBe("MODERATE");
    expect(difficultyBand(0.29)).toBe("HARD");
  });

  it("labels discrimination with Ebel's guidelines", () => {
    expect(discriminationBand(0.45)).toBe("VERY_GOOD");
    expect(discriminationBand(0.3)).toBe("GOOD");
    expect(discriminationBand(0.2)).toBe("FAIR");
    expect(discriminationBand(0.1)).toBe("POOR");
    expect(discriminationBand(-0.1)).toBe("NEGATIVE");
  });
});

describe("extremeGroups", () => {
  it("takes 27% from each end (rounded, at least one) with deterministic ties", () => {
    const students = Array.from({ length: 10 }, (_, i) => ({ studentId: `s${i}` }));
    const totals = new Map(students.map((s, i) => [s.studentId, i * 10]));
    const { upper, lower } = extremeGroups(students, totals);
    expect(upper.map((s) => s.studentId)).toEqual(["s9", "s8", "s7"]);
    expect(lower.map((s) => s.studentId)).toEqual(["s2", "s1", "s0"]);

    const tied = new Map([
      ["b", 50],
      ["a", 50],
    ]);
    const groups = extremeGroups([{ studentId: "b" }, { studentId: "a" }], tied);
    expect(groups.upper.map((s) => s.studentId)).toEqual(["a"]);
    expect(groups.lower.map((s) => s.studentId)).toEqual(["b"]);
  });
});

describe("analyseItem", () => {
  it("reports insufficient discrimination below the minimum number of students", () => {
    const observations = Array.from({ length: MIN_STUDENTS - 1 }, (_, i) =>
      obs(`s${i}`, i % 2 === 0 ? 100 : 0),
    );
    const stats = analyseItem(observations, new Map());
    expect(stats.received).toBe(MIN_STUDENTS - 1);
    expect(stats.difficulty).toBe(0.56);
    expect(stats.discrimination).toBeNull();
    expect(stats.discriminationBand).toBeNull();
  });

  it("computes p and D for a question that separates strong from weak students", () => {
    // 10 students; the top half (by total) answered correctly, the bottom half did not.
    const totals = new Map(Array.from({ length: 10 }, (_, i) => [`s${i}`, i * 10]));
    const observations = Array.from({ length: 10 }, (_, i) => obs(`s${i}`, i >= 5 ? 100 : 0));
    const stats = analyseItem(observations, totals);
    expect(stats.difficulty).toBe(0.5);
    expect(stats.difficultyBand).toBe("MODERATE");
    expect(stats.discrimination).toBe(1);
    expect(stats.discriminationBand).toBe("VERY_GOOD");
  });

  it("detects negative discrimination", () => {
    const totals = new Map(Array.from({ length: 10 }, (_, i) => [`s${i}`, i * 10]));
    const observations = Array.from({ length: 10 }, (_, i) => obs(`s${i}`, i < 5 ? 100 : 0));
    expect(analyseItem(observations, totals).discriminationBand).toBe("NEGATIVE");
  });

  it("counts penalties as 0, leaves pending essays out of p, and averages time", () => {
    const stats = analyseItem(
      [
        obs("a", 100, { timeSpentMs: 30_000 }),
        obs("b", -25, { timeSpentMs: 10_000 }),
        obs("c", null, { timeSpentMs: 20_000 }),
        obs("d", 0, { answered: false }),
      ],
      new Map(),
    );
    expect(stats).toMatchObject({
      received: 4,
      answered: 3,
      graded: 3,
      pending: 1,
      skipRate: 0.25,
      difficulty: 0.33,
      meanTimeMs: 20_000,
      medianTimeMs: 20_000,
    });
  });

  it("handles a question nobody has been graded on", () => {
    const stats = analyseItem([obs("a", null)], new Map());
    expect(stats.difficulty).toBeNull();
    expect(stats.difficultyBand).toBeNull();
    expect(stats.meanTimeMs).toBeNull();
  });
});

describe("optionCounts", () => {
  it("counts each selection once, as a share of students who answered", () => {
    const counts = optionCounts(
      [
        obs("a", 100, { selectedOptionIds: ["x", "x"] }),
        obs("b", 0, { selectedOptionIds: ["y"] }),
        obs("c", 0, { answered: false, selectedOptionIds: [] }),
        obs("d", 0, { selectedOptionIds: ["unknown"] }),
      ],
      ["x", "y", "z"],
    );
    expect(counts).toEqual([
      { optionId: "x", count: 1, share: 0.3333 },
      { optionId: "y", count: 1, share: 0.3333 },
      { optionId: "z", count: 0, share: 0 },
    ]);
  });
});

describe("topicPerformance", () => {
  it("aggregates earned / available marks per topic, weakest first", () => {
    const result = topicPerformance([
      { topics: ["Joins"], observations: [obs("a", 100), obs("b", 0)] },
      { topics: ["Joins", "Indexes"], observations: [obs("a", 100), obs("b", -50)] },
      { topics: ["Indexes"], observations: [obs("a", null)] },
    ]);
    expect(result).toEqual([
      { topic: "Indexes", questions: 2, answers: 2, score: 0.5 },
      { topic: "Joins", questions: 2, answers: 4, score: 0.5 },
    ]);
  });
});

describe("bestAttempts", () => {
  it("keeps the highest percentage per student; the earlier attempt wins ties", () => {
    const best = bestAttempts([
      { studentId: "a", attemptNo: 1, percentage: 40 },
      { studentId: "a", attemptNo: 2, percentage: 70 },
      { studentId: "b", attemptNo: 2, percentage: 50 },
      { studentId: "b", attemptNo: 1, percentage: 50 },
    ]);
    expect(best).toEqual([
      { studentId: "a", attemptNo: 2, percentage: 70 },
      { studentId: "b", attemptNo: 1, percentage: 50 },
    ]);
  });
});
