import { describe, expect, it } from "vitest";
import { canViewQuestionImage, type ImageAccessFacts } from "./image-access";

const none: ImageAccessFacts = {
  uploadedByUser: false,
  inVisibleBank: false,
  inOwnExam: false,
  inOwnAttempt: false,
};

describe("canViewQuestionImage", () => {
  it("lets admins see every picture (read-only role)", () => {
    expect(canViewQuestionImage("ADMIN", none)).toBe(true);
  });

  it("lets teachers see their uploads, pictures in banks they can see and in their exams", () => {
    expect(canViewQuestionImage("TEACHER", none)).toBe(false);
    expect(canViewQuestionImage("TEACHER", { ...none, uploadedByUser: true })).toBe(true);
    expect(canViewQuestionImage("TEACHER", { ...none, inVisibleBank: true })).toBe(true);
    expect(canViewQuestionImage("TEACHER", { ...none, inOwnExam: true })).toBe(true);
    // A student's attempt says nothing about a teacher.
    expect(canViewQuestionImage("TEACHER", { ...none, inOwnAttempt: true })).toBe(false);
  });

  it("lets students see only pictures of questions in their own attempts", () => {
    expect(canViewQuestionImage("STUDENT", { ...none, inOwnAttempt: true })).toBe(true);
    // Being in a bank or an exam is not enough: the exam must have been started.
    expect(
      canViewQuestionImage("STUDENT", {
        uploadedByUser: true,
        inVisibleBank: true,
        inOwnExam: true,
        inOwnAttempt: false,
      }),
    ).toBe(false);
  });
});
