import type { Difficulty, QuestionType, ScoringMode } from "@/generated/prisma/enums";

export type { Difficulty, QuestionType, ScoringMode };

export const QUESTION_TYPES = [
  "SINGLE_CHOICE",
  "MULTIPLE_CHOICE",
  "TRUE_FALSE",
  "SHORT_ANSWER",
  "NUMERIC",
  "ESSAY",
] as const satisfies readonly QuestionType[];

export const QUESTION_TYPE_LABEL: Record<QuestionType, string> = {
  SINGLE_CHOICE: "Single choice",
  MULTIPLE_CHOICE: "Multiple choice",
  TRUE_FALSE: "True / false",
  SHORT_ANSWER: "Short answer",
  NUMERIC: "Numeric",
  ESSAY: "Written answer",
};

export const QUESTION_TYPE_HINT: Record<QuestionType, string> = {
  SINGLE_CHOICE: "Exactly one correct option.",
  MULTIPLE_CHOICE: "One or more correct options; optional partial credit.",
  TRUE_FALSE: "A statement that is either true or false.",
  SHORT_ANSWER: "A word or phrase matched against accepted answers.",
  NUMERIC: "A number, correct within a tolerance.",
  ESSAY: "Typed or a photo of handwriting; the teacher marks it.",
};

/** Types graded automatically by the server (essays go to the manual grading queue). */
export const AUTO_GRADED_TYPES: readonly QuestionType[] = QUESTION_TYPES.filter(
  (t) => t !== "ESSAY",
);

export const DIFFICULTIES = ["EASY", "MEDIUM", "HARD"] as const satisfies readonly Difficulty[];

export const DIFFICULTY_LABEL: Record<Difficulty, string> = {
  EASY: "Easy",
  MEDIUM: "Medium",
  HARD: "Hard",
};

export const SCORING_MODES = [
  "PARTIAL",
  "ALL_OR_NOTHING",
] as const satisfies readonly ScoringMode[];

export const SCORING_MODE_LABEL: Record<ScoringMode, string> = {
  PARTIAL: "Partial credit",
  ALL_OR_NOTHING: "All or nothing",
};

export const QUESTION_LIMITS = {
  stemMax: 5000,
  explanationMax: 5000,
  optionMin: 2,
  optionMax: 8,
  optionTextMax: 1000,
  acceptedAnswersMax: 20,
  acceptedAnswerMax: 200,
  topicsMax: 10,
  topicNameMax: 60,
  marksMax: 1000,
  /** Description of a question picture, read out by screen readers. */
  imageAltMin: 3,
  imageAltMax: 300,
} as const;

export const TRUE_FALSE_OPTION_TEXT = { true: "True", false: "False" } as const;
