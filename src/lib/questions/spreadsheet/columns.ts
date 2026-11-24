import { QUESTION_LIMITS } from "../constants";

/**
 * Spreadsheet format for importing/exporting questions: one question per row.
 * The same columns are used for import, export and the downloadable template, so an
 * exported file can be edited and re-imported (round trip).
 */
export const OPTION_COLUMNS = Array.from(
  { length: QUESTION_LIMITS.optionMax },
  (_, i) => `option_${i + 1}` as const,
);

export const COLUMNS = [
  "type",
  "stem",
  ...OPTION_COLUMNS,
  "correct",
  "accepted_answers",
  "case_sensitive",
  "numeric_answer",
  "tolerance",
  "scoring_mode",
  "difficulty",
  "marks",
  "topics",
  "explanation",
] as const;

export type Column = (typeof COLUMNS)[number];
export type SheetRow = Partial<Record<Column, string>>;

export const REQUIRED_COLUMNS: readonly Column[] = ["type", "stem"];

/** Human help shown on the import page and in the template's notes. */
export const COLUMN_HELP: Record<string, string> = {
  type: "single, multiple, true_false, short, numeric or essay",
  stem: "The question text",
  "option_1 … option_8": "Answer options (choice questions)",
  correct:
    "Choice: letters or numbers of correct options, e.g. B or A,C. True/false: TRUE or FALSE. May also hold the answer for short/numeric",
  accepted_answers: "Short answer: accepted answers separated by |",
  case_sensitive: "Short answer: yes/no (default no)",
  numeric_answer: "Numeric: the correct number (use a dot for decimals)",
  tolerance: "Numeric: allowed ± difference (default 0)",
  scoring_mode: "Multiple choice: partial or all_or_nothing (default partial)",
  difficulty: "easy, medium or hard (default medium)",
  marks: "Positive number, up to 2 decimals (default 1)",
  topics: "Topic names separated by |; new names are created in the bank's subject",
  explanation: "Optional explanation or model answer",
};

const HEADER_ALIASES: Record<string, Column> = {
  question: "stem",
  question_text: "stem",
  text: "stem",
  answer: "correct",
  answers: "correct",
  correct_answer: "correct",
  correct_answers: "correct",
  correct_options: "correct",
  key: "correct",
  accepted: "accepted_answers",
  accepted_answer: "accepted_answers",
  case: "case_sensitive",
  number: "numeric_answer",
  numeric: "numeric_answer",
  scoring: "scoring_mode",
  level: "difficulty",
  points: "marks",
  mark: "marks",
  score: "marks",
  tags: "topics",
  topic: "topics",
  feedback: "explanation",
};

/** "Option A", "option-1", " OPTION_1 " → option_1; "Question" → stem; unknown → null. */
export function normalizeHeader(raw: string): Column | null {
  const key = raw
    .replace(/^﻿/, "")
    .trim()
    .toLowerCase()
    .replace(/[\s\-./]+/g, "_")
    .replace(/[^a-z0-9_]/g, "")
    .replace(/_+/g, "_")
    .replace(/^_|_$/g, "");
  const letterOption = /^option_?([a-h])$/.exec(key);
  if (letterOption?.[1]) return `option_${letterOption[1].charCodeAt(0) - 96}` as Column;
  const numberedOption = /^option_?([1-9])$/.exec(key);
  if (numberedOption?.[1]) {
    const n = Number(numberedOption[1]);
    return n <= QUESTION_LIMITS.optionMax ? (`option_${n}` as Column) : null;
  }
  if ((COLUMNS as readonly string[]).includes(key)) return key as Column;
  return HEADER_ALIASES[key] ?? null;
}
