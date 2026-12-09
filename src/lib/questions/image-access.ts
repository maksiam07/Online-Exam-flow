import type { RoleName } from "@/lib/rbac/permissions";

/**
 * What the server found out about a question picture and the person asking for it. Facts are
 * looked up only for the role that needs them (see image-service.ts).
 */
export type ImageAccessFacts = {
  /** The person uploaded it (a teacher still editing an unsaved question). */
  uploadedByUser: boolean;
  /** It is on a question in a bank the teacher can see (own or shared in their subject). */
  inVisibleBank: boolean;
  /** It is frozen in an exam the teacher created. */
  inOwnExam: boolean;
  /** It is on a question in one of the student's own attempts, i.e. the student has started
   *  that exam and was given that question. Never true before the exam is started. */
  inOwnAttempt: boolean;
};

/** Who may load a question picture. Students never see pictures of exams they have not started. */
export function canViewQuestionImage(role: RoleName, facts: ImageAccessFacts): boolean {
  switch (role) {
    case "ADMIN":
      return true;
    case "TEACHER":
      return facts.uploadedByUser || facts.inVisibleBank || facts.inOwnExam;
    case "STUDENT":
      return facts.inOwnAttempt;
  }
}
