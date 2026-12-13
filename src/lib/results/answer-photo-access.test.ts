import { describe, expect, it } from "vitest";
import { canViewAnswerPhoto } from "./answer-photo-access";

const none = { ownAttempt: false, ownExam: false };

describe("canViewAnswerPhoto", () => {
  it("lets admins see every photo", () => {
    expect(canViewAnswerPhoto("ADMIN", none)).toBe(true);
  });

  it("lets a teacher see photos only for their own exams", () => {
    expect(canViewAnswerPhoto("TEACHER", { ...none, ownExam: true })).toBe(true);
    expect(canViewAnswerPhoto("TEACHER", none)).toBe(false);
    // A teacher is never "the student" of an attempt.
    expect(canViewAnswerPhoto("TEACHER", { ...none, ownAttempt: true })).toBe(false);
  });

  it("lets a student see only the photos of their own attempt", () => {
    expect(canViewAnswerPhoto("STUDENT", { ...none, ownAttempt: true })).toBe(true);
    expect(canViewAnswerPhoto("STUDENT", none)).toBe(false);
    expect(canViewAnswerPhoto("STUDENT", { ...none, ownExam: true })).toBe(false);
  });
});
