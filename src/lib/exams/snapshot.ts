import { z } from "zod";
import { DIFFICULTIES, QUESTION_TYPES, SCORING_MODES } from "@/lib/questions/constants";
import { decimalString, type StoredQuestion } from "@/lib/questions/persist";

/**
 * A frozen copy of a question, taken when the exam is published and stored on ExamQuestion.
 * Grading and student views read only this, so later edits to the bank never change an exam
 * that is running or finished. It contains the answer key and must never be sent to students.
 */
export const questionSnapshotSchema = z.object({
  v: z.literal(1),
  questionId: z.string(),
  type: z.enum(QUESTION_TYPES),
  stem: z.string(),
  explanation: z.string().nullable(),
  difficulty: z.enum(DIFFICULTIES),
  scoringMode: z.enum(SCORING_MODES),
  options: z.array(z.object({ id: z.string(), text: z.string(), isCorrect: z.boolean() })),
  acceptedAnswers: z.array(z.string()),
  caseSensitive: z.boolean(),
  numericAnswer: z.string().nullable(),
  tolerance: z.string().nullable(),
  topics: z.array(z.string()),
  /** Picture shown with the question (Phase 10). Older snapshots have none. */
  image: z
    .object({
      id: z.string(),
      alt: z.string(),
      width: z.number().int().positive(),
      height: z.number().int().positive(),
    })
    .nullable()
    .default(null),
});

export type QuestionSnapshot = z.infer<typeof questionSnapshotSchema>;

export function buildQuestionSnapshot(
  question: Omit<StoredQuestion, "defaultMarks"> & {
    id: string;
    topics: string[];
    image?: { id: string; width: number; height: number } | null;
    imageAlt?: string | null;
  },
): QuestionSnapshot {
  return {
    v: 1,
    questionId: question.id,
    type: question.type,
    stem: question.stem,
    explanation: question.explanation,
    difficulty: question.difficulty,
    scoringMode: question.scoringMode,
    options: [...question.options]
      .sort((a, b) => a.position - b.position)
      .map(({ id, text, isCorrect }) => ({ id, text, isCorrect })),
    acceptedAnswers: [...question.acceptedAnswers],
    caseSensitive: question.caseSensitive,
    numericAnswer: question.numericAnswer === null ? null : decimalString(question.numericAnswer),
    tolerance: question.tolerance === null ? null : decimalString(question.tolerance),
    topics: [...question.topics].sort(),
    image: question.image
      ? {
          id: question.image.id,
          alt: question.imageAlt ?? "",
          width: question.image.width,
          height: question.image.height,
        }
      : null,
  };
}

export function parseQuestionSnapshot(value: unknown): QuestionSnapshot {
  return questionSnapshotSchema.parse(value);
}
