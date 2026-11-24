import { deriveSeed, mulberry32, sample, shuffled } from "@/lib/domain/shuffle";
import type { QuestionType } from "@/lib/questions/constants";

/**
 * Decides, for one attempt, which questions the student gets, in which order, and in which
 * order each question's options appear. Pure and deterministic in `seed`.
 */

export type LayoutQuestion = {
  examQuestionId: string;
  type: QuestionType;
  optionIds: readonly string[];
};

export type LayoutInput = {
  fixed: ReadonlyArray<LayoutQuestion & { position: number }>;
  rules: ReadonlyArray<{
    id: string;
    position: number;
    count: number;
    pool: readonly LayoutQuestion[];
  }>;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  seed: number;
};

export type LayoutItem = { examQuestionId: string; position: number; optionOrder: string[] };

/** True/false keeps "True, False"; only genuine choice lists are shuffled. */
const SHUFFLABLE: readonly QuestionType[] = ["SINGLE_CHOICE", "MULTIPLE_CHOICE"];

export function optionOrderFor(q: LayoutQuestion, shuffleOptions: boolean, seed: number): string[] {
  if (!shuffleOptions || !SHUFFLABLE.includes(q.type)) return [...q.optionIds];
  return shuffled(q.optionIds, mulberry32(deriveSeed(seed, `opts:${q.examQuestionId}`)));
}

export function buildAttemptLayout(input: LayoutInput): LayoutItem[] {
  const fixed = [...input.fixed].sort((a, b) => a.position - b.position);
  const drawn = [...input.rules]
    .sort((a, b) => a.position - b.position)
    .flatMap((rule) =>
      sample(rule.pool, rule.count, mulberry32(deriveSeed(input.seed, `rule:${rule.id}`))),
    );

  const combined: LayoutQuestion[] = [...fixed, ...drawn];
  const ordered = input.shuffleQuestions
    ? shuffled(combined, mulberry32(deriveSeed(input.seed, "order")))
    : combined;

  return ordered.map((q, position) => ({
    examQuestionId: q.examQuestionId,
    position,
    optionOrder: optionOrderFor(q, input.shuffleOptions, input.seed),
  }));
}
