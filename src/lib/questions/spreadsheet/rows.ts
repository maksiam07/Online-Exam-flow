import {
  questionInputSchema,
  topicNameSchema,
  type QuestionInput,
} from "@/lib/validation/question";
import { QUESTION_LIMITS, type QuestionType } from "../constants";
import { decimalString, trueFalseAnswerOf, type StoredQuestion } from "../persist";
import { OPTION_COLUMNS, type Column, type SheetRow } from "./columns";
import { restoreNeutralized } from "./csv-safety";

export type CellIssue = { column: Column | "row"; message: string };

/** `Omit` that keeps each member of a union separate (plain `Omit` collapses the union). */
type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

/** A validated question from a row; the bank and topic ids are resolved later by the importer. */
export type ImportedQuestion = DistributiveOmit<QuestionInput, "bankId" | "topicIds">;

export type ParsedRow =
  | { ok: true; question: ImportedQuestion; topicNames: string[] }
  | { ok: false; errors: CellIssue[] };

// ─────────────────────────────── helpers ───────────────────────────────

/** Splits "a | b \| c" on unescaped pipes; "\|" stays a literal pipe. */
export function splitList(value: string): string[] {
  const parts: string[] = [];
  let current = "";
  for (let i = 0; i < value.length; i++) {
    const ch = value[i];
    if (ch === "\\" && value[i + 1] === "|") {
      current += "|";
      i++;
    } else if (ch === "|") {
      parts.push(current);
      current = "";
    } else {
      current += ch;
    }
  }
  parts.push(current);
  return parts.map((p) => p.trim()).filter(Boolean);
}

export function joinList(values: readonly string[]): string {
  return values.map((v) => v.replace(/\|/g, "\\|")).join(" | ");
}

const TYPE_ALIASES: Record<string, QuestionType> = {
  single: "SINGLE_CHOICE",
  single_choice: "SINGLE_CHOICE",
  singlechoice: "SINGLE_CHOICE",
  radio: "SINGLE_CHOICE",
  multiple: "MULTIPLE_CHOICE",
  multiple_choice: "MULTIPLE_CHOICE",
  multiplechoice: "MULTIPLE_CHOICE",
  multi: "MULTIPLE_CHOICE",
  mcq: "MULTIPLE_CHOICE",
  checkbox: "MULTIPLE_CHOICE",
  true_false: "TRUE_FALSE",
  truefalse: "TRUE_FALSE",
  tf: "TRUE_FALSE",
  boolean: "TRUE_FALSE",
  short: "SHORT_ANSWER",
  short_answer: "SHORT_ANSWER",
  shortanswer: "SHORT_ANSWER",
  fill_in: "SHORT_ANSWER",
  numeric: "NUMERIC",
  number: "NUMERIC",
  numerical: "NUMERIC",
  essay: "ESSAY",
  long: "ESSAY",
  long_answer: "ESSAY",
  open: "ESSAY",
};

export function parseType(raw: string): QuestionType | null {
  const key = raw
    .trim()
    .toLowerCase()
    .replace(/[\s/\-]+/g, "_");
  return TYPE_ALIASES[key] ?? null;
}

const TRUE_WORDS = new Set(["true", "t", "yes", "y", "1", "correct"]);
const FALSE_WORDS = new Set(["false", "f", "no", "n", "0", "incorrect"]);

export function parseBoolean(raw: string): boolean | null {
  const key = raw.trim().toLowerCase();
  if (TRUE_WORDS.has(key)) return true;
  if (FALSE_WORDS.has(key)) return false;
  return null;
}

function parseDifficulty(raw: string) {
  const key = raw.trim().toLowerCase();
  if (key === "" || key === "medium" || key === "moderate" || key === "normal") return "MEDIUM";
  if (key === "easy" || key === "simple") return "EASY";
  if (key === "hard" || key === "difficult") return "HARD";
  return null;
}

function parseScoring(raw: string) {
  const key = raw
    .trim()
    .toLowerCase()
    .replace(/[\s\-]+/g, "_");
  if (key === "" || key === "partial" || key === "partial_credit") return "PARTIAL";
  if (["all_or_nothing", "allornothing", "strict", "exact", "none"].includes(key))
    return "ALL_OR_NOTHING";
  return null;
}

/** "B", "a, c", "1;3", "2 4" → zero-based indexes into the option columns. */
export function parseCorrectIndexes(raw: string): number[] | null {
  const tokens = raw
    .split(/[\s,;|]+/)
    .map((t) => t.trim())
    .filter(Boolean);
  const indexes: number[] = [];
  for (const token of tokens) {
    let index: number;
    if (/^[a-h]$/i.test(token)) index = token.toLowerCase().charCodeAt(0) - 97;
    else if (/^[1-8]$/.test(token)) index = Number(token) - 1;
    else return null;
    if (!indexes.includes(index)) indexes.push(index);
  }
  return indexes;
}

/** Numbers must use a dot; "3,14" is rejected instead of being silently misread. */
function numericCell(raw: string): string | null {
  const value = raw.trim().replace(/\s+/g, "");
  if (value === "") return "";
  return /^[-+]?(\d+(\.\d*)?|\.\d+)([eE][-+]?\d+)?$/.test(value) ? value : null;
}

/** Schema path → the spreadsheet column a teacher should fix. */
function columnForPath(path: ReadonlyArray<PropertyKey>, optionColumns: Column[]): Column | "row" {
  const [head, index] = path;
  switch (head) {
    case "stem":
      return "stem";
    case "options":
      return typeof index === "number" ? (optionColumns[index] ?? "correct") : "correct";
    case "correctAnswer":
      return "correct";
    case "acceptedAnswers":
      return "accepted_answers";
    case "numericAnswer":
      return "numeric_answer";
    case "tolerance":
      return "tolerance";
    case "marks":
      return "marks";
    case "explanation":
      return "explanation";
    case "difficulty":
      return "difficulty";
    case "scoringMode":
      return "scoring_mode";
    default:
      return "row";
  }
}

// ─────────────────────────────── import ───────────────────────────────

/** Converts one spreadsheet row into a validated question (or a list of cell-level errors). */
export function parseSheetRow(row: SheetRow): ParsedRow {
  const cell = (column: Column) => restoreNeutralized((row[column] ?? "").trim());
  const errors: CellIssue[] = [];

  const type = parseType(cell("type"));
  if (!type) {
    return {
      ok: false,
      errors: [
        {
          column: "type",
          message: cell("type")
            ? `Unknown type "${cell("type")}". Use single, multiple, true_false, short, numeric or essay`
            : "Type is required",
        },
      ],
    };
  }

  const difficulty = parseDifficulty(cell("difficulty"));
  if (!difficulty) errors.push({ column: "difficulty", message: "Use easy, medium or hard" });

  const marksCell = numericCell(cell("marks"));
  if (marksCell === null)
    errors.push({ column: "marks", message: "Marks must be a number (use a dot for decimals)" });

  const topicNames: string[] = [];
  for (const name of splitList(cell("topics"))) {
    const parsed = topicNameSchema.safeParse(name);
    if (!parsed.success)
      errors.push({
        column: "topics",
        message: parsed.error.issues[0]?.message ?? "Invalid topic",
      });
    else if (!topicNames.some((t) => t.toLowerCase() === parsed.data.toLowerCase()))
      topicNames.push(parsed.data);
  }
  if (topicNames.length > QUESTION_LIMITS.topicsMax) {
    errors.push({ column: "topics", message: `Use at most ${QUESTION_LIMITS.topicsMax} topics` });
  }

  const candidate: Record<string, unknown> = {
    bankId: "import",
    type,
    stem: cell("stem"),
    explanation: cell("explanation"),
    difficulty: difficulty ?? "MEDIUM",
    marks: marksCell === "" || marksCell === null ? "1" : marksCell,
    topicIds: [],
  };

  // Option columns actually used, in column order; `correct` refers to the column numbers.
  const usedOptionColumns: Column[] = [];

  switch (type) {
    case "SINGLE_CHOICE":
    case "MULTIPLE_CHOICE": {
      const correct = parseCorrectIndexes(cell("correct"));
      if (correct === null) {
        errors.push({
          column: "correct",
          message: "Use option letters (A–H) or numbers (1–8), e.g. B or A,C",
        });
      }
      const options: { text: string; isCorrect: boolean }[] = [];
      OPTION_COLUMNS.forEach((column, index) => {
        const text = cell(column);
        if (text) {
          usedOptionColumns.push(column);
          options.push({ text, isCorrect: correct?.includes(index) ?? false });
        } else if (correct?.includes(index)) {
          errors.push({
            column: "correct",
            message: `Option ${index + 1} is marked correct but ${column} is empty`,
          });
        }
      });
      candidate.options = options;
      if (type === "MULTIPLE_CHOICE") {
        const scoring = parseScoring(cell("scoring_mode"));
        if (!scoring)
          errors.push({ column: "scoring_mode", message: "Use partial or all_or_nothing" });
        candidate.scoringMode = scoring ?? "PARTIAL";
      }
      break;
    }
    case "TRUE_FALSE": {
      const answer = parseBoolean(cell("correct"));
      if (answer === null) {
        errors.push({
          column: "correct",
          message: cell("correct")
            ? "Use TRUE or FALSE"
            : "Put TRUE or FALSE in the correct column",
        });
      }
      candidate.correctAnswer = answer ?? true;
      break;
    }
    case "SHORT_ANSWER": {
      // Teachers often type the answer into "correct"; accept it there too.
      candidate.acceptedAnswers = splitList(cell("accepted_answers") || cell("correct"));
      const caseCell = cell("case_sensitive");
      const caseSensitive = caseCell ? parseBoolean(caseCell) : false;
      if (caseSensitive === null)
        errors.push({ column: "case_sensitive", message: "Use yes or no" });
      candidate.caseSensitive = caseSensitive ?? false;
      break;
    }
    case "NUMERIC": {
      const answer = numericCell(cell("numeric_answer") || cell("correct"));
      const tolerance = numericCell(cell("tolerance"));
      if (answer === null)
        errors.push({
          column: "numeric_answer",
          message: "Must be a number (use a dot for decimals)",
        });
      else if (answer === "")
        errors.push({ column: "numeric_answer", message: "The correct number is required" });
      if (tolerance === null)
        errors.push({ column: "tolerance", message: "Must be a number (use a dot for decimals)" });
      candidate.numericAnswer = answer ?? "";
      candidate.tolerance = tolerance === null || tolerance === "" ? "0" : tolerance;
      break;
    }
    case "ESSAY":
      break;
  }

  const parsed = questionInputSchema.safeParse(candidate);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const column = columnForPath(issue.path, usedOptionColumns);
      // Avoid repeating a message already produced by the cell-level checks above.
      if (!errors.some((e) => e.column === column)) errors.push({ column, message: issue.message });
    }
  }
  if (errors.length > 0 || !parsed.success) return { ok: false, errors };

  const { bankId: _bankId, topicIds: _topicIds, ...question } = parsed.data;
  return { ok: true, question: question as ImportedQuestion, topicNames };
}

// ─────────────────────────────── export ───────────────────────────────

const TYPE_EXPORT_NAME: Record<QuestionType, string> = {
  SINGLE_CHOICE: "single",
  MULTIPLE_CHOICE: "multiple",
  TRUE_FALSE: "true_false",
  SHORT_ANSWER: "short",
  NUMERIC: "numeric",
  ESSAY: "essay",
};

/** A stored question → one spreadsheet row in the import format. */
export function questionToSheetRow(q: StoredQuestion & { topics: string[] }): SheetRow {
  const row: SheetRow = {
    type: TYPE_EXPORT_NAME[q.type],
    stem: q.stem,
    difficulty: q.difficulty.toLowerCase(),
    marks: decimalString(q.defaultMarks),
    topics: joinList(q.topics),
    explanation: q.explanation ?? "",
  };
  const options = [...q.options].sort((a, b) => a.position - b.position);
  if (q.type === "SINGLE_CHOICE" || q.type === "MULTIPLE_CHOICE") {
    options.forEach((o, i) => {
      const column = OPTION_COLUMNS[i];
      if (column) row[column] = o.text;
    });
    row.correct = options
      .map((o, i) => (o.isCorrect ? String.fromCharCode(65 + i) : null))
      .filter(Boolean)
      .join(",");
    if (q.type === "MULTIPLE_CHOICE")
      row.scoring_mode = q.scoringMode === "PARTIAL" ? "partial" : "all_or_nothing";
  }
  if (q.type === "TRUE_FALSE") row.correct = trueFalseAnswerOf(options) ? "TRUE" : "FALSE";
  if (q.type === "SHORT_ANSWER") {
    row.accepted_answers = joinList(q.acceptedAnswers);
    row.case_sensitive = q.caseSensitive ? "yes" : "no";
  }
  if (q.type === "NUMERIC") {
    row.numeric_answer = decimalString(q.numericAnswer);
    row.tolerance = decimalString(q.tolerance) || "0";
  }
  return row;
}
