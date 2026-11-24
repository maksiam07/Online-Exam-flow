import type { Difficulty, ResultsVisibility, ReviewMode } from "../../src/generated/prisma/enums";

/**
 * Demo exams. Windows are relative to the moment the seed runs so the demo always has an
 * open exam, an upcoming one, a closed one and a draft.
 */
export type SeedExam = {
  id: string;
  title: string;
  instructions?: string;
  subjectCode: string;
  ownerEmail: string;
  /** Offsets from "now" in hours. */
  startsInHours: number;
  endsInHours: number;
  durationMinutes: number;
  passMarks: string;
  negativeMarkPercent: string;
  maxAttempts: number;
  resultsVisibility: ResultsVisibility;
  reviewMode: ReviewMode;
  requireFullscreen?: boolean;
  /** Seed question ids, e.g. "seed-bank-cse201-core-q01". */
  fixed: string[];
  rules: Array<{ count: number; marksEach: string; difficulty?: Difficulty; topic?: string }>;
  groupCodes: string[];
  publish: boolean;
  /** Past exams only: finished attempts for these students (indexes into the seed's student list). */
  simulate?: { studentIndexes: number[]; gradeEssaysFor: number };
};

const db = (n: number) => `seed-bank-cse201-core-q${String(n).padStart(2, "0")}`;
const calc = (n: number) => `seed-bank-mat101-practice-q${String(n).padStart(2, "0")}`;

export const SEED_EXAMS: SeedExam[] = [
  {
    id: "seed-exam-cse201-quiz1",
    title: "Quiz 1 — SQL and Normalisation",
    instructions:
      "20 minutes. Wrong answers cost a quarter of the question's marks, so do not guess blindly.",
    subjectCode: "CSE-201",
    ownerEmail: "teacher@examflow.test",
    startsInHours: -24,
    endsInHours: 24 * 30,
    durationMinutes: 20,
    passMarks: "5",
    negativeMarkPercent: "25",
    maxAttempts: 2,
    resultsVisibility: "IMMEDIATE",
    reviewMode: "FULL",
    fixed: [db(1), db(3), db(8), db(9), db(5)],
    rules: [{ count: 3, marksEach: "1", topic: "Transactions" }],
    groupCodes: ["CSE-3A"],
    publish: true,
  },
  {
    id: "seed-exam-cse201-midterm",
    title: "Midterm — Database Systems",
    instructions: "90 minutes. Fullscreen is requested; leaving the exam tab is recorded.",
    subjectCode: "CSE-201",
    ownerEmail: "teacher@examflow.test",
    startsInHours: 24 * 7,
    endsInHours: 24 * 7 + 3,
    durationMinutes: 90,
    passMarks: "15",
    negativeMarkPercent: "0",
    maxAttempts: 1,
    resultsVisibility: "AFTER_CLOSE",
    reviewMode: "RESPONSES",
    requireFullscreen: true,
    fixed: [db(13)],
    rules: [
      { count: 4, marksEach: "1", difficulty: "EASY" },
      { count: 4, marksEach: "2", difficulty: "MEDIUM" },
      { count: 3, marksEach: "3", difficulty: "HARD" },
    ],
    groupCodes: ["CSE-3A"],
    publish: true,
  },
  {
    id: "seed-exam-cse201-diagnostic",
    title: "Diagnostic test — Week 1",
    subjectCode: "CSE-201",
    ownerEmail: "teacher@examflow.test",
    startsInHours: -24 * 10,
    endsInHours: -24 * 3,
    durationMinutes: 30,
    passMarks: "9",
    negativeMarkPercent: "0",
    maxAttempts: 1,
    resultsVisibility: "MANUAL",
    reviewMode: "FULL",
    fixed: [db(1), db(2), db(4), db(14), db(20), db(27), db(6)],
    rules: [],
    groupCodes: ["CSE-3A"],
    publish: true,
    // Eleven of the twelve CSE-3A students took it (enough for the discrimination index,
    // which needs 10); nine essays are already graded, the rest wait in the teacher's grading
    // queue, and results are not released yet.
    simulate: { studentIndexes: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10], gradeEssaysFor: 9 },
  },
  {
    id: "seed-exam-mat101-limits",
    title: "Practice quiz — Limits",
    subjectCode: "MAT-101",
    ownerEmail: "teacher2@examflow.test",
    startsInHours: 24 * 3,
    endsInHours: 24 * 5,
    durationMinutes: 15,
    passMarks: "3",
    negativeMarkPercent: "0",
    maxAttempts: 3,
    resultsVisibility: "IMMEDIATE",
    reviewMode: "FULL",
    fixed: [calc(1), calc(2), calc(3), calc(4)],
    rules: [],
    groupCodes: ["MATH-1B"],
    publish: false,
  },
];
