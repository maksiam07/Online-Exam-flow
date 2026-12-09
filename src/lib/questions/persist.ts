import type { Difficulty, QuestionType, ScoringMode } from "./constants";
import { TRUE_FALSE_OPTION_TEXT } from "./constants";
import type { QuestionInput } from "@/lib/validation/question";

/** Column values for a Question row, independent of how it is written (create/update/import). */
export type QuestionRecord = {
  type: QuestionType;
  stem: string;
  explanation: string | null;
  difficulty: Difficulty;
  defaultMarks: string;
  scoringMode: ScoringMode;
  acceptedAnswers: string[];
  caseSensitive: boolean;
  numericAnswer: string | null;
  tolerance: string | null;
  imageId: string | null;
  imageAlt: string | null;
};

export type OptionRecord = { id?: string; text: string; isCorrect: boolean; position: number };

/**
 * Maps validated input to database columns. Fields that do not apply to the type are reset,
 * so switching a question from e.g. NUMERIC to SHORT_ANSWER never leaves a stale answer key.
 * Decimals are passed as strings so no floating-point rounding happens on the way to Postgres.
 */
export function toQuestionRecord(input: QuestionInput): {
  record: QuestionRecord;
  options: OptionRecord[];
} {
  const record: QuestionRecord = {
    type: input.type,
    stem: input.stem,
    explanation: input.explanation ?? null,
    difficulty: input.difficulty,
    defaultMarks: String(input.marks),
    scoringMode: "PARTIAL",
    acceptedAnswers: [],
    caseSensitive: false,
    numericAnswer: null,
    tolerance: null,
    // The description is kept only together with a picture (both or neither, CHECK).
    imageId: input.imageId ?? null,
    imageAlt: input.imageId ? (input.imageAlt ?? null) : null,
  };

  switch (input.type) {
    case "SINGLE_CHOICE":
      return { record, options: input.options.map((o, i) => ({ ...o, position: i })) };
    case "MULTIPLE_CHOICE":
      return {
        record: { ...record, scoringMode: input.scoringMode },
        options: input.options.map((o, i) => ({ ...o, position: i })),
      };
    case "TRUE_FALSE":
      return {
        record,
        options: [
          { text: TRUE_FALSE_OPTION_TEXT.true, isCorrect: input.correctAnswer, position: 0 },
          { text: TRUE_FALSE_OPTION_TEXT.false, isCorrect: !input.correctAnswer, position: 1 },
        ],
      };
    case "SHORT_ANSWER":
      return {
        record: {
          ...record,
          acceptedAnswers: input.acceptedAnswers,
          caseSensitive: input.caseSensitive,
        },
        options: [],
      };
    case "NUMERIC":
      return {
        record: {
          ...record,
          numericAnswer: String(input.numericAnswer),
          tolerance: String(input.tolerance),
        },
        options: [],
      };
    case "ESSAY":
      return { record, options: [] };
  }
}

/** Stored question → the shape the editor and exporter work with. */
export type StoredQuestion = {
  type: QuestionType;
  stem: string;
  explanation: string | null;
  difficulty: Difficulty;
  defaultMarks: { toString(): string };
  scoringMode: ScoringMode;
  acceptedAnswers: string[];
  caseSensitive: boolean;
  numericAnswer: { toString(): string } | null;
  tolerance: { toString(): string } | null;
  options: { id: string; text: string; isCorrect: boolean; position: number }[];
};

export function trueFalseAnswerOf(options: StoredQuestion["options"]): boolean {
  const trueOption = options.find((o) => o.text === TRUE_FALSE_OPTION_TEXT.true);
  return trueOption?.isCorrect ?? true;
}

/** Normalises Prisma Decimal strings like "2.50" → "2.5" for display and round-tripping. */
export function decimalString(value: { toString(): string } | null | undefined): string {
  if (value === null || value === undefined) return "";
  const n = Number(value.toString());
  return Number.isFinite(n) ? String(n) : value.toString();
}
