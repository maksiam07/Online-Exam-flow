import type { RoleName } from "@/lib/rbac/permissions";

/** What the database says about one viewer and one answer photo. */
export type AnswerPhotoFacts = {
  /** The photo belongs to the viewer's own attempt. */
  ownAttempt: boolean;
  /** The viewer created the exam the attempt belongs to. */
  ownExam: boolean;
};

/**
 * Who may see a photo of a handwritten answer: the student who took it, the exam's teacher
 * (to mark it) and admins. Other teachers and students may not: it is a student's work.
 */
export function canViewAnswerPhoto(role: RoleName, facts: AnswerPhotoFacts): boolean {
  if (role === "ADMIN") return true;
  if (role === "TEACHER") return facts.ownExam;
  return facts.ownAttempt;
}
