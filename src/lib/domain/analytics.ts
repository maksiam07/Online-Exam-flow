/**
 * Exam analytics: descriptive statistics, score distribution and classical item analysis.
 * Pure and framework-free. Statistics are descriptive, so ordinary floating point is fine
 * here (marks themselves are always integer cents, see `marks.ts`).
 *
 * Item analysis follows classical test theory:
 * - difficulty index p = mean of (score on the item / marks of the item), each clamped to 0..1
 *   (a penalised wrong answer counts as 0, so p stays a proportion);
 * - discrimination index D = p(top 27%) − p(bottom 27%), ranking the students who received the
 *   item by their total percentage. Below `MIN_STUDENTS` the index is reported as insufficient.
 */

export const MIN_STUDENTS = 10;
export const GROUP_FRACTION = 0.27;

export type ScoreStats = {
  count: number;
  mean: number;
  median: number;
  /** Population standard deviation (the class is the whole population of interest). */
  stdDev: number;
  min: number;
  max: number;
};

function round(value: number, places: number): number {
  const factor = 10 ** places;
  return Math.round(value * factor) / factor;
}

export function median(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/** Summary of a list of percentages (0..100), rounded to two decimals. null for no data. */
export function describeScores(values: readonly number[]): ScoreStats | null {
  if (values.length === 0) return null;
  const mean = values.reduce((sum, v) => sum + v, 0) / values.length;
  const variance = values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / values.length;
  return {
    count: values.length,
    mean: round(mean, 2),
    median: round(median(values)!, 2),
    stdDev: round(Math.sqrt(variance), 2),
    min: round(Math.min(...values), 2),
    max: round(Math.max(...values), 2),
  };
}

export type DistributionBucket = { label: string; from: number; to: number; count: number };

/**
 * Histogram of percentages in buckets of `size` points: [0,10), [10,20) … [90,100].
 * The last bucket includes 100 so a perfect score is never dropped.
 */
export function scoreDistribution(values: readonly number[], size = 10): DistributionBucket[] {
  const buckets: DistributionBucket[] = [];
  for (let from = 0; from < 100; from += size) {
    const to = Math.min(100, from + size);
    buckets.push({ label: `${from}–${to}`, from, to, count: 0 });
  }
  for (const raw of values) {
    const value = Math.min(100, Math.max(0, raw));
    const index = Math.min(buckets.length - 1, Math.floor(value / size));
    buckets[index]!.count++;
  }
  return buckets;
}

/** One student's answer to one question (from their best attempt). */
export type ItemObservation = {
  studentId: string;
  /** null while an essay waits for a teacher; such answers are left out of p and D. */
  awardedCents: number | null;
  marksCents: number;
  answered: boolean;
  timeSpentMs: number;
  /** Choice questions: the options the student selected. */
  selectedOptionIds?: readonly string[];
};

export type DifficultyBand = "EASY" | "MODERATE" | "HARD";
export type DiscriminationBand = "VERY_GOOD" | "GOOD" | "FAIR" | "POOR" | "NEGATIVE";

export type ItemStats = {
  /** Students who received the question. */
  received: number;
  answered: number;
  /** Answers with a grade (everything except essays still waiting for a teacher). */
  graded: number;
  pending: number;
  /** Share of students who received the question but left it blank, 0..1. */
  skipRate: number;
  difficulty: number | null;
  difficultyBand: DifficultyBand | null;
  /** null when fewer than MIN_STUDENTS graded answers exist. */
  discrimination: number | null;
  discriminationBand: DiscriminationBand | null;
  meanTimeMs: number | null;
  medianTimeMs: number | null;
};

/** Item score as a proportion of its marks, clamped to 0..1. */
export function itemScore(observation: { awardedCents: number; marksCents: number }): number {
  if (observation.marksCents <= 0) return 0;
  return Math.min(1, Math.max(0, observation.awardedCents / observation.marksCents));
}

/** Usual reading of p: above 0.8 most students got it right, below 0.3 most did not. */
export function difficultyBand(p: number): DifficultyBand {
  if (p >= 0.8) return "EASY";
  if (p >= 0.3) return "MODERATE";
  return "HARD";
}

/** Ebel's guidelines for the discrimination index. */
export function discriminationBand(d: number): DiscriminationBand {
  if (d < 0) return "NEGATIVE";
  if (d >= 0.4) return "VERY_GOOD";
  if (d >= 0.3) return "GOOD";
  if (d >= 0.2) return "FAIR";
  return "POOR";
}

function mean(values: readonly number[]): number | null {
  return values.length === 0 ? null : values.reduce((s, v) => s + v, 0) / values.length;
}

/**
 * Upper and lower groups: the top and bottom `GROUP_FRACTION` of students by total
 * percentage (at least one student each). Ties are broken by student id so the result is
 * deterministic.
 */
export function extremeGroups<T extends { studentId: string }>(
  items: readonly T[],
  totals: ReadonlyMap<string, number>,
): { upper: T[]; lower: T[] } {
  const ranked = [...items].sort((a, b) => {
    const diff = (totals.get(b.studentId) ?? 0) - (totals.get(a.studentId) ?? 0);
    return diff !== 0 ? diff : a.studentId.localeCompare(b.studentId);
  });
  const size = Math.max(1, Math.round(ranked.length * GROUP_FRACTION));
  return { upper: ranked.slice(0, size), lower: ranked.slice(-size) };
}

/**
 * Statistics for one question. `totals` maps each student to their total percentage on the
 * exam (best attempt); only students present in `observations` are considered.
 */
export function analyseItem(
  observations: readonly ItemObservation[],
  totals: ReadonlyMap<string, number>,
): ItemStats {
  const received = observations.length;
  const answered = observations.filter((o) => o.answered).length;
  const graded = observations.filter(
    (o): o is ItemObservation & { awardedCents: number } => o.awardedCents !== null,
  );
  const scores = graded.map(itemScore);
  const difficulty = mean(scores);

  let discrimination: number | null = null;
  if (graded.length >= MIN_STUDENTS) {
    const { upper, lower } = extremeGroups(graded, totals);
    discrimination = mean(upper.map(itemScore))! - mean(lower.map(itemScore))!;
  }

  const times = observations.map((o) => o.timeSpentMs).filter((t) => t > 0);
  const meanTime = mean(times);
  const medianTime = median(times);

  return {
    received,
    answered,
    graded: graded.length,
    pending: received - graded.length,
    skipRate: received === 0 ? 0 : round((received - answered) / received, 4),
    difficulty: difficulty === null ? null : round(difficulty, 2),
    difficultyBand: difficulty === null ? null : difficultyBand(round(difficulty, 2)),
    discrimination: discrimination === null ? null : round(discrimination, 2),
    discriminationBand:
      discrimination === null ? null : discriminationBand(round(discrimination, 2)),
    meanTimeMs: meanTime === null ? null : Math.round(meanTime),
    medianTimeMs: medianTime === null ? null : Math.round(medianTime),
  };
}

export type OptionCount = { optionId: string; count: number; share: number };

/** How often each option was chosen, as a count and a share of the students who answered. */
export function optionCounts(
  observations: readonly ItemObservation[],
  optionIds: readonly string[],
): OptionCount[] {
  const answered = observations.filter((o) => o.answered);
  const counts = new Map(optionIds.map((id) => [id, 0]));
  for (const o of answered) {
    for (const id of new Set(o.selectedOptionIds ?? [])) {
      if (counts.has(id)) counts.set(id, counts.get(id)! + 1);
    }
  }
  return optionIds.map((id) => {
    const count = counts.get(id) ?? 0;
    return {
      optionId: id,
      count,
      share: answered.length === 0 ? 0 : round(count / answered.length, 4),
    };
  });
}

export type TopicStats = { topic: string; questions: number; answers: number; score: number };

/**
 * Performance per topic: total marks earned / total marks available over every graded answer
 * of questions tagged with that topic (a question with two topics counts for both).
 */
export function topicPerformance(
  items: ReadonlyArray<{ topics: readonly string[]; observations: readonly ItemObservation[] }>,
): TopicStats[] {
  const byTopic = new Map<
    string,
    { questions: number; answers: number; earned: number; max: number }
  >();
  for (const item of items) {
    const graded = item.observations.filter((o) => o.awardedCents !== null);
    for (const topic of item.topics) {
      const entry = byTopic.get(topic) ?? { questions: 0, answers: 0, earned: 0, max: 0 };
      entry.questions++;
      entry.answers += graded.length;
      for (const o of graded) {
        entry.earned += Math.max(0, o.awardedCents!);
        entry.max += o.marksCents;
      }
      byTopic.set(topic, entry);
    }
  }
  return [...byTopic.entries()]
    .map(([topic, e]) => ({
      topic,
      questions: e.questions,
      answers: e.answers,
      score: e.max === 0 ? 0 : round(e.earned / e.max, 4),
    }))
    .sort((a, b) => a.score - b.score || a.topic.localeCompare(b.topic));
}

/**
 * Each student's best attempt (highest percentage; the earlier attempt wins a tie), the same
 * rule the results page uses for class figures.
 */
export function bestAttempts<
  T extends { studentId: string; attemptNo: number; percentage: number },
>(attempts: readonly T[]): T[] {
  const best = new Map<string, T>();
  for (const attempt of attempts) {
    const current = best.get(attempt.studentId);
    if (
      !current ||
      attempt.percentage > current.percentage ||
      (attempt.percentage === current.percentage && attempt.attemptNo < current.attemptNo)
    ) {
      best.set(attempt.studentId, attempt);
    }
  }
  return [...best.values()];
}
