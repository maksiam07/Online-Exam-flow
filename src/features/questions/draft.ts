import type { Difficulty, QuestionType, ScoringMode } from "@/lib/questions/constants";

/**
 * The editor's form state. It carries the fields of *every* question type at once so the
 * teacher can switch type without losing typing; `draftToInput` then picks the fields that
 * apply and hands them to the shared `questionInputSchema`.
 */
export type QuestionDraft = {
  bankId: string;
  type: QuestionType;
  stem: string;
  explanation: string;
  difficulty: Difficulty;
  marks: string;
  topicIds: string[];
  options: { id?: string; text: string; isCorrect: boolean }[];
  scoringMode: ScoringMode;
  trueFalseAnswer: "true" | "false";
  /** One accepted answer per line. */
  acceptedAnswersText: string;
  caseSensitive: boolean;
  numericAnswer: string;
  tolerance: string;
  /** Uploaded picture ("" = none) and its description. */
  imageId: string;
  imageAlt: string;
};

export function emptyDraft(bankId = ""): QuestionDraft {
  return {
    bankId,
    type: "SINGLE_CHOICE",
    stem: "",
    explanation: "",
    difficulty: "MEDIUM",
    marks: "1",
    topicIds: [],
    options: [
      { text: "", isCorrect: true },
      { text: "", isCorrect: false },
      { text: "", isCorrect: false },
      { text: "", isCorrect: false },
    ],
    scoringMode: "PARTIAL",
    trueFalseAnswer: "true",
    acceptedAnswersText: "",
    caseSensitive: false,
    numericAnswer: "",
    tolerance: "0",
    imageId: "",
    imageAlt: "",
  };
}

/** Picks the type-relevant fields; validation happens afterwards with questionInputSchema. */
export function draftToInput(d: QuestionDraft): Record<string, unknown> {
  const common = {
    bankId: d.bankId,
    type: d.type,
    stem: d.stem,
    explanation: d.explanation,
    difficulty: d.difficulty,
    marks: d.marks,
    topicIds: d.topicIds,
    imageId: d.imageId,
    imageAlt: d.imageId ? d.imageAlt : "",
  };
  switch (d.type) {
    case "SINGLE_CHOICE":
      return { ...common, options: d.options };
    case "MULTIPLE_CHOICE":
      return { ...common, options: d.options, scoringMode: d.scoringMode };
    case "TRUE_FALSE":
      return { ...common, correctAnswer: d.trueFalseAnswer === "true" };
    case "SHORT_ANSWER":
      return {
        ...common,
        acceptedAnswers: d.acceptedAnswersText
          .split(/\r?\n/)
          .map((line) => line.trim())
          .filter(Boolean),
        caseSensitive: d.caseSensitive,
      };
    case "NUMERIC":
      return {
        ...common,
        numericAnswer: d.numericAnswer,
        tolerance: d.tolerance === "" ? "0" : d.tolerance,
      };
    case "ESSAY":
      return common;
  }
}

/** Maps a validation path on the *input* back to the form field that shows the error. */
export function inputPathToDraftPath(path: ReadonlyArray<PropertyKey>): string {
  const [head, ...rest] = path.map(String);
  if (head === "correctAnswer") return "trueFalseAnswer";
  if (head === "acceptedAnswers") return "acceptedAnswersText";
  if (head === "options" && rest.length === 0) return "options.root";
  return [head, ...rest].join(".");
}
