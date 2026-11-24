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
