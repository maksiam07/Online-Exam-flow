import type { Prisma } from "@/generated/prisma/client";
import type { RoleName } from "@/lib/rbac/permissions";

/** Exams are owned by their creator; other teachers cannot see or change them. */
export function ownedExamWhere(
  user: { id: string; role: RoleName },
  examId: string,
): Prisma.ExamWhereInput {
  return { id: examId, createdById: user.role === "TEACHER" ? user.id : "__nobody__" };
}

/** Students assigned directly or through any of their groups. */
export function assignedToStudentWhere(studentId: string): Prisma.ExamWhereInput {
  return {
    assignments: {
      some: { OR: [{ studentId }, { group: { members: { some: { studentId } } } }] },
    },
  };
}

/**
 * Exams a user may *read* results and analytics for: teachers their own, admins every exam
 * (read-only; admins never grade or change exams).
 */
export function readableExamWhere(
  user: { id: string; role: RoleName },
  examId: string,
): Prisma.ExamWhereInput {
  if (user.role === "ADMIN") return { id: examId };
  return ownedExamWhere(user, examId);
}
