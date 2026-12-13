import { readFileSync } from "node:fs";
import path from "node:path";

/** Accounts and data the end-to-end tests rely on (created by the seed and global setup). */
export const E2E = {
  studentEmail: "e2e-student@examflow.test",
  teacherEmail: "teacher@examflow.test",
  adminEmail: "admin@examflow.test",
  subjectCode: "CSE-201",
} as const;

export const FIXTURE_PATH = path.join(__dirname, ".fixture.json");

export const AUTH_FILE = {
  student: path.join(__dirname, ".auth", "student.json"),
  teacher: path.join(__dirname, ".auth", "teacher.json"),
  admin: path.join(__dirname, ".auth", "admin.json"),
} as const;

export type FixtureQuestion = {
  type: "SINGLE_CHOICE" | "TRUE_FALSE" | "MULTIPLE_CHOICE" | "NUMERIC";
  stem: string;
  correctOptions: string[];
  numericAnswer: string | null;
};

/** The exam's first question carries a picture (frozen into the exam only, not the bank). */
export type FixtureImage = { id: string; stem: string; alt: string };

/** An open exam with one written question, for photos of handwritten answers. */
export type FixtureWrittenExam = { examId: string; examTitle: string; stem: string };

export type E2EFixture = {
  examId: string;
  examTitle: string;
  questions: FixtureQuestion[];
  image: FixtureImage;
  written: FixtureWrittenExam;
  /** A draft exam without questions, where the teacher writes one. */
  draftExamId: string;
  /** An open exam nobody is invited to yet: the teacher invites the E2E student during a test. */
  invite: { examId: string; examTitle: string };
};

/** Questions the picture-upload test creates; removed again by prepare-db. */
export const PICTURE_QUESTION_PREFIX = "E2E picture question";

/** Questions the teacher writes inside the draft exam; removed again by prepare-db. */
export const EXAM_QUESTION_PREFIX = "E2E exam question";

export function readFixture(): E2EFixture {
  return JSON.parse(readFileSync(FIXTURE_PATH, "utf8")) as E2EFixture;
}

/** The password of every demo account (from .env); typed only into the local login form. */
export function demoPassword(): string {
  const value = process.env.SEED_DEMO_PASSWORD;
  if (!value) throw new Error("SEED_DEMO_PASSWORD is not set.");
  return value;
}
