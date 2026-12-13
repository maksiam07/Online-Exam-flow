import "server-only";
import { examPhase } from "@/lib/exams/phase";
import { decimalString } from "@/lib/questions/persist";
import { db } from "@/lib/server/db";

/**
 * A teacher's "classes" are the subjects an administrator assigned to them (SubjectTeacher).
 * A teacher without any class can do nothing yet: no exams, no batches, no student lists.
 */
export async function teachesAnyClass(teacherId: string): Promise<boolean> {
  const row = await db.subjectTeacher.findFirst({
    where: { teacherId, subject: { archived: false } },
    select: { subjectId: true },
  });
  return row !== null;
}

/** The teacher's classes with a few counts, for "My classes" and the overview. */
export async function listTeacherClasses(teacherId: string) {
  const rows = await db.subjectTeacher.findMany({
    where: { teacherId, subject: { archived: false } },
    orderBy: { subject: { code: "asc" } },
    select: {
      subject: {
        select: {
          id: true,
          code: true,
          name: true,
          description: true,
          _count: { select: { teachers: true } },
          exams: {
            where: { createdById: teacherId, status: { not: "ARCHIVED" } },
            select: { id: true },
          },
        },
      },
    },
  });
  return rows.map(({ subject: { exams, _count, ...s } }) => ({
    ...s,
    teacherCount: _count.teachers,
    examCount: exams.length,
  }));
}

export type TeacherClass = Awaited<ReturnType<typeof listTeacherClasses>>[number];

/** One class the teacher teaches: details, co-teachers, linked batches and their own exams. */
export async function getTeacherClass(teacherId: string, subjectId: string, now: Date) {
  const subject = await db.subject.findFirst({
    where: { id: subjectId, archived: false, teachers: { some: { teacherId } } },
    select: {
      id: true,
      code: true,
      name: true,
      description: true,
      teachers: {
        orderBy: { teacher: { name: "asc" } },
        select: { teacher: { select: { id: true, name: true, email: true } } },
      },
      groups: {
        orderBy: { name: "asc" },
        select: { id: true, name: true, code: true, _count: { select: { members: true } } },
      },
      exams: {
        where: { createdById: teacherId },
        orderBy: { startsAt: "desc" },
        select: {
          id: true,
          title: true,
          status: true,
          startsAt: true,
          endsAt: true,
          durationMinutes: true,
          totalMarks: true,
          _count: { select: { questions: true, attempts: true } },
        },
      },
    },
  });
  if (!subject) return null;
  return {
    ...subject,
    teachers: subject.teachers.map((t) => t.teacher),
    exams: subject.exams.map((e) => ({
      ...e,
      phase: examPhase(e, now),
      totalMarks: decimalString(e.totalMarks),
    })),
  };
}

export type TeacherClassDetail = NonNullable<Awaited<ReturnType<typeof getTeacherClass>>>;
