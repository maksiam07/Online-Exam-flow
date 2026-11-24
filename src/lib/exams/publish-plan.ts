import type { Difficulty, QuestionType } from "@/lib/questions/constants";
import { centsToMarks } from "@/lib/domain/marks";

/**
 * Pure planning step behind "Publish". It decides which bank questions form each random
 * rule's pool, totals the marks and lists every problem that blocks publishing. The same
 * function powers the live checklist in the exam builder, so what the teacher sees is
 * exactly what publishing will do.
 */

export type CandidateQuestion = {
  id: string;
  bankId: string;
  type: QuestionType;
  difficulty: Difficulty;
  topicIds: readonly string[];
  archived: boolean;
};

export type RuleSpec = {
  id: string;
  position: number;
  count: number;
  marksEachCents: number;
  bankId: string | null;
  topicId: string | null;
  difficulty: Difficulty | null;
  type: QuestionType | null;
};

export type FixedSpec = {
  questionId: string;
  position: number;
  marksCents: number;
  archived: boolean;
};

export type RuleStat = { ruleId: string; matching: number; poolSize: number; required: number };

export type PublishPlan = {
  /** ruleId → question ids forming that rule's pool (pools are disjoint). */
  pools: Record<string, string[]>;
  ruleStats: RuleStat[];
  questionsPerAttempt: number;
  totalMarksCents: number;
  problems: string[];
};

export function matchesRule(q: CandidateQuestion, rule: RuleSpec): boolean {
  if (q.archived) return false;
  if (rule.bankId && q.bankId !== rule.bankId) return false;
  if (rule.topicId && !q.topicIds.includes(rule.topicId)) return false;
  if (rule.difficulty && q.difficulty !== rule.difficulty) return false;
  if (rule.type && q.type !== rule.type) return false;
  return true;
}

export function planExam(
  fixed: readonly FixedSpec[],
  rules: readonly RuleSpec[],
  candidates: readonly CandidateQuestion[],
  passMarksCents: number,
): PublishPlan {
  const problems: string[] = [];
  if (fixed.length === 0 && rules.length === 0) {
    problems.push("Add at least one question or random rule.");
  }

  const orderedFixed = [...fixed].sort((a, b) => a.position - b.position);
  orderedFixed.forEach((f, i) => {
    if (f.archived)
      problems.push(
        `Question ${i + 1} in the fixed list has been archived. Remove it or restore it in the bank.`,
      );
  });

  // A question that is fixed can never also be drawn at random.
  const fixedIds = new Set(fixed.map((f) => f.questionId));
  const available = candidates.filter((c) => !c.archived && !fixedIds.has(c.id));

  // Pools must be disjoint (a question can appear at most once per attempt). The most specific
  // rule — the one with the fewest matching questions — claims its questions first, so a rule
  // like "2 hard SQL questions" is not starved by a broader "5 SQL questions" rule.
  const ordered = [...rules].sort((a, b) => a.position - b.position);
  const matching = new Map(ordered.map((r) => [r.id, available.filter((c) => matchesRule(c, r))]));
  const claimOrder = [...ordered].sort(
    (a, b) =>
      (matching.get(a.id)?.length ?? 0) - (matching.get(b.id)?.length ?? 0) ||
      a.position - b.position,
  );

  const taken = new Set<string>();
  const pools: Record<string, string[]> = {};
  for (const rule of claimOrder) {
    const pool = (matching.get(rule.id) ?? []).filter((c) => !taken.has(c.id)).map((c) => c.id);
    pool.forEach((id) => taken.add(id));
    pools[rule.id] = pool;
  }

  const ruleStats: RuleStat[] = ordered.map((rule, i) => {
    const poolSize = pools[rule.id]?.length ?? 0;
    const stat = {
      ruleId: rule.id,
      matching: matching.get(rule.id)?.length ?? 0,
      poolSize,
      required: rule.count,
    };
    if (poolSize < rule.count) {
      const shared =
        stat.matching > poolSize
          ? ` (${stat.matching - poolSize} matching questions are used by other rules or the fixed list)`
          : "";
      problems.push(
        `Random rule ${i + 1} needs ${rule.count} questions but its pool has only ${poolSize}${shared}.`,
      );
    }
    return stat;
  });

  const questionsPerAttempt = fixed.length + rules.reduce((n, r) => n + r.count, 0);
  const totalMarksCents =
    fixed.reduce((sum, f) => sum + f.marksCents, 0) +
    rules.reduce((sum, r) => sum + r.count * r.marksEachCents, 0);

  if (passMarksCents > totalMarksCents && questionsPerAttempt > 0) {
    problems.push(
      `The pass mark (${centsToMarks(passMarksCents)}) is higher than the total marks (${centsToMarks(totalMarksCents)}).`,
    );
  }

  return { pools, ruleStats, questionsPerAttempt, totalMarksCents, problems };
}
