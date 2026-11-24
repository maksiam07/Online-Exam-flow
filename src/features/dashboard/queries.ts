import "server-only";
import { db } from "@/lib/server/db";

export async function getAdminOverview(now: Date) {
  const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const [openExams, attemptsThisWeek, failedEmails] = await Promise.all([
    db.exam.count({ where: { status: "PUBLISHED", startsAt: { lte: now }, endsAt: { gt: now } } }),
    db.attempt.count({ where: { startedAt: { gte: weekAgo } } }),
    db.notification.count({ where: { emailStatus: "FAILED" } }),
  ]);
  const [byRole, subjects, groups, pendingVerification, recentUsers] = await Promise.all([
    db.user.groupBy({ by: ["roleId"], _count: { _all: true } }),
    db.subject.count({ where: { archived: false } }),
    db.group.count(),
    db.user.count({ where: { emailVerifiedAt: null } }),
    db.user.findMany({
      orderBy: { createdAt: "desc" },
      take: 5,
      select: {
        id: true,
        name: true,
        email: true,
        createdAt: true,
        role: { select: { name: true } },
      },
    }),
  ]);
  const roles = await db.role.findMany({ select: { id: true, name: true } });
  const countFor = (name: string) => {
    const role = roles.find((r) => r.name === name);
    return byRole.find((row) => row.roleId === role?.id)?._count._all ?? 0;
  };
  return {
    admins: countFor("ADMIN"),
    teachers: countFor("TEACHER"),
    students: countFor("STUDENT"),
    subjects,
    groups,
    pendingVerification,
    recentUsers,
    openExams,
    attemptsThisWeek,
    failedEmails,
  };
}

export async function getTeacherOverview(teacherId: string) {
  const [bankCount, questionCount, subjects, groups] = await Promise.all([
    db.questionBank.count({ where: { ownerId: teacherId } }),
    db.question.count({ where: { bank: { ownerId: teacherId }, archived: false } }),
    db.subjectTeacher.findMany({
      where: { teacherId, subject: { archived: false } },
      orderBy: { subject: { code: "asc" } },
      select: {
        subject: {
          select: { id: true, code: true, name: true, _count: { select: { topics: true } } },
        },
      },
    }),
    db.group.findMany({
      where: { createdById: teacherId },
      orderBy: { name: "asc" },
      select: { id: true, name: true, code: true, _count: { select: { members: true } } },
    }),
  ]);
  return { bankCount, questionCount, subjects: subjects.map((s) => s.subject), groups };
}

export async function getStudentOverview(studentId: string) {
  const memberships = await db.groupMember.findMany({
    where: { studentId },
    orderBy: { group: { name: "asc" } },
    select: {
      group: {
        select: {
          id: true,
          name: true,
          code: true,
          subject: { select: { code: true, name: true } },
        },
      },
    },
  });
  return { groups: memberships.map((m) => m.group) };
}
